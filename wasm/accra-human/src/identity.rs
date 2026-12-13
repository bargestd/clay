//! Identity safety (ADR-0009, PROMPT.md §4.2): every face sits at least `D_MIN` from every source identity in the
//! whitened identity space; a face nearer than that is pushed out along the line from the source, to `D_MIN`.
//!
//! **Until the face library (Phase 4b)** there are no source identities: GNM is a model, not a set of people. The
//! sources here are synthetic, seeded draws of N(0, 1) over the identity coefficients, so the check and the push run
//! and are tested end to end; Phase 4b replaces them with the library's registered identities and sets `D_MIN` from
//! its own spread.

/// provisional, in whitened units (one unit is one standard deviation of real faces along a component)
pub const D_MIN: f32 = 2.0;
pub const SYNTHETIC_SOURCES: usize = 32;
const SEED: u64 = 0x5EED_2026_1120;

/// the synthetic sources, `SYNTHETIC_SOURCES` × k coefficients
pub fn synthetic_sources(k: usize) -> Vec<Vec<f32>> {
    let mut state = SEED;
    let mut next = move || {
        // splitmix64, then a uniform in (0, 1)
        state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64 + 0.5 / (1u64 << 53) as f64
    };
    (0..SYNTHETIC_SOURCES)
        .map(|_| {
            (0..k)
                .map(|_| {
                    // Box–Muller, one of the pair
                    let (u, v) = (next(), next());
                    ((-2.0 * u.ln()).sqrt() * (std::f64::consts::TAU * v).cos()) as f32
                })
                .collect()
        })
        .collect()
}

/// what the guard found: the nearest source, its distance before, and whether the face was pushed
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Guard {
    pub nearest: usize,
    pub before: f32,
    pub after: f32,
    pub pushed: bool,
}

/// push `c` out to `D_MIN` from the nearest source, if it is nearer. A face exactly on a source goes out along the
/// first component
pub fn guard(c: &mut [f32], sources: &[Vec<f32>]) -> Guard {
    let mut g = Guard { before: f32::INFINITY, ..Default::default() };
    if sources.is_empty() || c.is_empty() {
        return g;
    }
    for (i, s) in sources.iter().enumerate() {
        let d = c.iter().zip(s).map(|(a, b)| (a - b) * (a - b)).sum::<f32>().sqrt();
        if d < g.before {
            g.before = d;
            g.nearest = i;
        }
    }
    g.after = g.before;
    if g.before < D_MIN {
        let s = &sources[g.nearest];
        if g.before > 1e-6 {
            let f = D_MIN / g.before;
            for (x, si) in c.iter_mut().zip(s) {
                *x = si + (*x - si) * f;
            }
        } else {
            c.copy_from_slice(s);
            c[0] += D_MIN;
        }
        g.after = D_MIN;
        g.pushed = true;
        // a push can bring another source nearer than D_MIN only if two sources are under 2·D_MIN apart; the check
        // runs once more and reports the nearest after the push
        for s in sources {
            let d = c.iter().zip(s).map(|(a, b)| (a - b) * (a - b)).sum::<f32>().sqrt();
            g.after = g.after.min(d);
        }
    }
    g
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sources_are_seeded_and_standard() {
        let a = synthetic_sources(113);
        assert_eq!(a, synthetic_sources(113));
        let all: Vec<f32> = a.iter().flatten().copied().collect();
        let mean = all.iter().sum::<f32>() / all.len() as f32;
        let var = all.iter().map(|x| (x - mean) * (x - mean)).sum::<f32>() / all.len() as f32;
        assert!(mean.abs() < 0.1 && (var - 1.0).abs() < 0.1, "mean {mean}, var {var}");
    }

    #[test]
    fn a_face_near_a_source_is_pushed_to_d_min() {
        let s = synthetic_sources(113);
        let mut c = s[5].clone();
        c[3] += 0.5;
        let g = guard(&mut c, &s);
        assert!(g.pushed && g.nearest == 5 && (g.before - 0.5).abs() < 1e-5);
        let d = c.iter().zip(&s[5]).map(|(a, b)| (a - b) * (a - b)).sum::<f32>().sqrt();
        assert!((d - D_MIN).abs() < 1e-4 && g.after >= D_MIN - 1e-4, "{d} {g:?}");
        // on the source itself
        let mut c = s[7].clone();
        assert!(guard(&mut c, &s).pushed);
        // the mean face is far from every source (≈ √113 ≈ 10.6)
        let mut z = vec![0.0; 113];
        let g = guard(&mut z, &s);
        assert!(!g.pushed && g.before > 6.0, "{g:?}");
    }
}
