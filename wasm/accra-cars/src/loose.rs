//! What comes off a vehicle, out of its own model: the corners of one part alone over the same vertices, and the place it is turned about (src/game/draw.ts; the loops were there until
//! 1 Jan 2027). Asked once a model and part, when the first of it comes off.
//!
//! A vertex's part byte (`pm`, two bytes a vertex: the part, the model's slot): five bits the part, two a panel's number or a wheel's axle, the top one a turning wheel's. The colour's
//! occlusion byte has in its lowest bit the panel's number over three, in its second the outside mirror's mark (src/npc/materials.ts panelGlsl, src/editor/carPanels.ts SIDE_MIRROR).

/// `what`: 0 an okada rider's helmet and visor; 1, 2 the outside mirrors, left and right; 3 .. 6 the wheels, front left, front right, rear left, rear right; 7 the bonnet, 8 the boot;
/// 9 all but an okada's own rider
pub const ALL_BUT_RIDER: u32 = 9;
const HELMET: u8 = 19;
const VISOR: u8 = 26;
const RIDER: std::ops::RangeInclusive<u8> = 16..=19;

fn is(what: u32, pm: u8, occ: u8, z: f32) -> bool {
    let (part, two, turns) = (pm & 31, pm >> 5 & 3, pm > 127);
    match what {
        0 => part == HELMET || part == VISOR,
        1 | 2 => !turns && two == 1 && occ & 3 == 2 && (z > 0.0) == (what == 2),
        3..=6 => turns && two as u32 == (what - 3) / 2 && (z > 0.0) == (what % 2 == 0),
        7 => !turns && two == 3 && occ & 1 == 0,
        8 => !turns && two == 1 && occ & 1 == 1,
        _ => !(RIDER.contains(&part) || part == VISOR),
    }
}

/// The middle (three floats' bits: a wheel's of its box, else of its vertices), then the corners of every triangle that is whole in it
pub fn part(pos: &[f32], pm: &[u8], col: &[u8], corners: impl ExactSizeIterator<Item = u32>, what: u32) -> Vec<u32> {
    let n = pm.len() / 2;
    let (pos, col) = (&pos[..n * 3], &col[..n * 4]);
    let on: Vec<bool> = (0..n).map(|v| is(what, pm[v * 2], col[v * 4 + 3], pos[v * 3 + 2])).collect();
    let mut out = Vec::with_capacity(3 + if what == ALL_BUT_RIDER { corners.len() } else { 1024 });
    out.extend([0u32; 3]);
    let mut seen = vec![false; n];
    let (mut sum, mut count) = ([0f64; 3], 0u32);
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    let mut t = [0u32; 3];
    for (k, v) in corners.enumerate() {
        t[k % 3] = v;
        if k % 3 != 2 || !t.iter().all(|&v| on[v as usize]) { continue; }
        out.extend(t);
        for v in t.map(|v| v as usize) {
            if std::mem::replace(&mut seen[v], true) { continue; }
            count += 1;
            for a in 0..3 {
                let x = pos[v * 3 + a];
                sum[a] += x as f64;
                (lo[a], hi[a]) = (lo[a].min(x), hi[a].max(x));
            }
        }
    }
    if count > 0 {
        for a in 0..3 {
            out[a] = (if (3..=6).contains(&what) { (lo[a] + hi[a]) * 0.5 } else { (sum[a] / count as f64) as f32 }).to_bits();
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// four triangles: a front left wheel's, a front right's, the bonnet's, a door with its mirror
    fn model() -> (Vec<f32>, Vec<u8>, Vec<u8>, Vec<u32>) {
        let (mut pos, mut pm, mut col) = (vec![], vec![], vec![]);
        for (p, occ, z) in [(128 + 5, 255, -0.8), (128 + 5, 255, 0.8), (96 + 1, 254, 0.0), (32 + 1, 254, -0.9)] {
            for k in 0..3 {
                pos.extend([k as f32, (k % 2) as f32, z]);
                pm.extend([p, 7]);
                col.extend([9, 9, 9, occ]);
            }
        }
        (pos, pm, col, (0..12).collect())
    }

    #[test]
    fn each_part_is_its_own() {
        let (pos, pm, col, ix) = model();
        let get = |what| part(&pos, &pm, &col, ix.iter().copied(), what)[3..].to_vec();
        assert_eq!(get(3), [0, 1, 2]);
        assert_eq!(get(4), [3, 4, 5]);
        assert_eq!(get(7), [6, 7, 8]);
        assert_eq!(get(1), [9, 10, 11]);
        assert!(get(2).is_empty() && get(5).is_empty() && get(8).is_empty() && get(0).is_empty());
        assert_eq!(get(9).len(), 12);
    }

    #[test]
    fn a_wheel_turns_about_its_box_s_middle() {
        let (pos, pm, col, ix) = model();
        let w = part(&pos, &pm, &col, ix.iter().copied(), 3);
        assert_eq!([0, 1, 2].map(|k| f32::from_bits(w[k])), [1.0, 0.5, -0.8]);
    }
}
