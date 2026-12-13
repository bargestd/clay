//! The fit's quality report (C6; PROMPT §7.9), measured on the fitted garment against its rest shape and the body:
//!
//! - **Strain:** per triangle, max(|σ1 − 1|, |σ2 − 1|) of the deformation gradient (geom::strain); the largest, the
//!   99th percentile, and the shares over `strainWarn` and `strainFail`, over the triangles that aren't slivers
//!   (fit::SLIVER_DEG), whose count is reported. Two of them:
//!   - **strain**, §7.9's as written: the fitted triangle against the rest one. It counts the body's own change: from
//!     the neutral adult reference to an average man, hm08's own skin has p99 0.49 and 12 % of its triangles over
//!     0.25, so a garment that follows the body can't be under it (Phase C's worklog).
//!   - **fit strain**: the fitted triangle against the rest one carried by the body's own change under it, the
//!     anchors' cage maps blended by their weights (L_t = [B′−A′, C′−A′, n′]·[B−A, C−A, n]⁻¹ per cage triangle). What
//!     the fit adds, which §14's gate is applied to (ADR-0019; under "always fit, no sizes" the cloth is meant to
//!     grow with the body).
//! - **Penetration:** over every vertex (not only the push-out's probes), within PENETRATION_REACH: the share inside
//!   the skin of its own regions (φ < 0; §14's gate), the share within ε of it, and `contact`, the share inside
//!   another limb's skin only, where the body touches itself (between a heavy body's thighs; surface.rs).
//! - **Rigidity:** the largest RMS deviation of a rigid group from its own Kabsch fit.
//! - **Detail:** the detail energy (detail::energy) per unit of the garment's area, fitted over rest: how much of the
//!   folds survive (C7 wants ≥ `detailEnergyMin`). Per unit of area because the energy is a squared length summed over
//!   the vertices: it scales with the garment's size², and a garment on a smaller body isn't flatter for it.

use super::super::geom::strain::{strain, strains};
use super::super::geom::vec::*;
use super::surface::Surface;
use super::{detail, rigid, Bound, CageAt, CageTopo, FitStats, Garment, Scratch};

/// how far inside the body the report looks for a vertex (well past the fit's own reach, so a vertex the push-out
/// never probed still counts)
pub const PENETRATION_REACH: f32 = 0.05;

/// the strain's summary over the triangles that aren't slivers: by count, and by the share of the garment's rest area
/// (what is seen: a fixture copied from the body keeps its 1–2 mm triangles at the nipples and the navel, where a
/// millimetre is 50 % strain and invisible)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Strain {
    pub max: f32,
    pub p99: f32,
    pub warn: f32,
    pub fail: f32,
    pub warn_area: f32,
    pub fail_area: f32,
}

impl Strain {
    /// `s` and `area` per triangle, in the same order
    fn of(s: &[f32], area: &[f32], warn: f32, fail: f32) -> Strain {
        let t = s.len().max(1) as f32;
        let total = area.iter().map(|&a| a as f64).sum::<f64>().max(1e-30);
        let share = |lim: f32| (s.iter().zip(area).filter(|(&x, _)| x > lim).map(|(_, &a)| a as f64).sum::<f64>() / total) as f32;
        let mut r = Strain {
            warn: s.iter().filter(|&&x| x > warn).count() as f32 / t,
            fail: s.iter().filter(|&&x| x > fail).count() as f32 / t,
            warn_area: share(warn),
            fail_area: share(fail),
            ..Default::default()
        };
        let mut sorted = s.to_vec();
        sorted.sort_by(f32::total_cmp);
        if let Some(&m) = sorted.last() {
            r.max = m;
            r.p99 = sorted[((sorted.len() - 1) as f32 * 0.99).round() as usize];
        }
        r
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Report {
    pub vertices: u32,
    pub triangles: u32,
    pub strain: Strain,
    pub fit_strain: Strain,
    pub slivers: u32,
    pub penetration: f32,
    pub clearance: f32,
    pub contact: f32,
    pub deepest: f32,
    pub rigid_rms: f32,
    pub detail_ratio: f32,
    pub fit: FitStats,
}

pub fn report(g: &Garment, b: &Bound, topo: &CageTopo, pos: &[f32], skin: &Surface, fit: FitStats, sc: &mut Scratch) -> Report {
    let n = g.vertices();
    let p = &g.params;
    strains(&g.rest, pos, &g.tris, &mut sc.strain);
    let keep = |s: &mut Vec<f32>| {
        let mut k = 0;
        for t in 0..s.len() {
            if !g.sliver[t] {
                s[k] = s[t];
                k += 1;
            }
        }
        s.truncate(k);
    };
    keep(&mut sc.strain);
    let slivers = (g.tris.len() - sc.strain.len()) as u32;
    let mut area: Vec<f32> = g.tris.iter().map(|t| super::super::geom::frame::area(get(&g.rest, t[0] as usize), get(&g.rest, t[1] as usize), get(&g.rest, t[2] as usize))).collect();
    keep(&mut area);
    let mut r = Report { vertices: n as u32, triangles: g.tris.len() as u32, slivers, fit, ..Default::default() };
    r.strain = Strain::of(&sc.strain, &area, p.strain_warn, p.strain_fail);
    fit_strains(g, b, topo, &sc.cage, pos, &mut sc.strain);
    keep(&mut sc.strain);
    r.fit_strain = Strain::of(&sc.strain, &area, p.strain_warn, p.strain_fail);
    let eps = g.template.epsilon;
    let (mut inside, mut close, mut contact) = (0u32, 0u32, 0u32);
    for v in 0..n {
        let p = get(pos, v);
        let own = skin.signed(p, PENETRATION_REACH, b.mask(v)).map(|x| x.0);
        if let Some(d) = own {
            r.deepest = r.deepest.min(d);
            inside += (d < 0.0) as u32;
            close += (d < eps) as u32;
        }
        if own.is_none_or(|d| d >= 0.0) && skin.signed(p, PENETRATION_REACH, u32::MAX).is_some_and(|x| x.0 < 0.0) {
            contact += 1;
        }
    }
    let nf = n.max(1) as f32;
    (r.penetration, r.clearance, r.contact) = (inside as f32 / nf, close as f32 / nf, contact as f32 / nf);
    r.rigid_rms = rigid::rigidity(g, pos);
    let e = detail::energy(pos, &g.adj, p.smooth_iterations, p.smooth_lambda, &g.group, &mut sc.smooth_b, &mut sc.smooth);
    // per unit of area: the energy grows as the square of the garment's size, so on a smaller body (11y M in shorts
    // bound on the 14-year-old) it fell to 0.798 with every fold intact
    let total = |x: &[f32]| g.tris.iter().map(|t| super::super::geom::frame::area(get(x, t[0] as usize), get(x, t[1] as usize), get(x, t[2] as usize)) as f64).sum::<f64>();
    let (a0, a1) = (total(&g.rest), total(pos));
    r.detail_ratio = if b.energy > 0.0 && a1 > 0.0 { (e / b.energy * a0 / a1) as f32 } else { 1.0 };
    r
}

/// each vertex's signed distance to the skin of its own regions (within PENETRATION_REACH, else +∞), the
/// penetration dots' data (I2), into `out`
pub fn distances(g: &Garment, b: &Bound, pos: &[f32], skin: &Surface, out: &mut Vec<f32>) {
    out.clear();
    out.extend((0..g.vertices()).map(|v| skin.signed(get(pos, v), PENETRATION_REACH, b.mask(v)).map_or(f32::INFINITY, |x| x.0)));
}

/// each cage triangle's map from the authoring body to this one: L = [B′−A′, C′−A′, n′]·[B−A, C−A, n]⁻¹
fn cage_maps(rest: &CageAt, now: &CageAt, tris: &[[u32; 3]], out: &mut Vec<[[f64; 3]; 3]>) {
    out.clear();
    for (t, tr) in tris.iter().enumerate() {
        let cols = |at: &CageAt| {
            let a = get(&at.pos, tr[0] as usize);
            let (u, v, w) = (sub(get(&at.pos, tr[1] as usize), a), sub(get(&at.pos, tr[2] as usize), a), at.frames[t].n);
            [[u[0] as f64, v[0] as f64, w[0] as f64], [u[1] as f64, v[1] as f64, w[1] as f64], [u[2] as f64, v[2] as f64, w[2] as f64]]
        };
        let (m, m2) = (cols(rest), cols(now));
        out.push(match inv3(&m) {
            Some(i) => mul3(&m2, &i),
            None => [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]],
        });
    }
}

fn inv3(m: &[[f64; 3]; 3]) -> Option<[[f64; 3]; 3]> {
    let c = |r0: usize, r1: usize, c0: usize, c1: usize| m[r0][c0] * m[r1][c1] - m[r0][c1] * m[r1][c0];
    let cof = [[c(1, 2, 1, 2), -c(1, 2, 0, 2), c(1, 2, 0, 1)], [-c(0, 2, 1, 2), c(0, 2, 0, 2), -c(0, 2, 0, 1)], [c(0, 1, 1, 2), -c(0, 1, 0, 2), c(0, 1, 0, 1)]];
    let det = m[0][0] * cof[0][0] + m[0][1] * cof[0][1] + m[0][2] * cof[0][2];
    if det.abs() < 1e-30 {
        return None;
    }
    let mut out = [[0.0; 3]; 3];
    for (i, row) in out.iter_mut().enumerate() {
        for (j, x) in row.iter_mut().enumerate() {
            *x = cof[j][i] / det;
        }
    }
    Some(out)
}

fn mul3(a: &[[f64; 3]; 3], b: &[[f64; 3]; 3]) -> [[f64; 3]; 3] {
    let mut o = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            o[i][j] = (0..3).map(|k| a[i][k] * b[k][j]).sum();
        }
    }
    o
}

/// each garment triangle's fit strain (see the module's note): its corners' blended cage maps, averaged, carry the
/// rest triangle; strain against the fitted one
pub fn fit_strains(g: &Garment, b: &Bound, topo: &CageTopo, now: &CageAt, pos: &[f32], out: &mut Vec<f32>) {
    let mut maps = Vec::new();
    cage_maps(&b.ref_cage, now, &topo.tris, &mut maps);
    let bind = &b.binding;
    let k = bind.anchors;
    let n = g.vertices();
    let mut lv = vec![[[0.0f64; 3]; 3]; n];
    for (v, l) in lv.iter_mut().enumerate() {
        for j in v * k..v * k + k {
            let w = bind.anchor_weight[j] as f64;
            if w == 0.0 {
                continue;
            }
            let m = &maps[bind.cage_tri[j] as usize];
            for r in 0..3 {
                for c in 0..3 {
                    l[r][c] += w * m[r][c];
                }
            }
        }
    }
    out.clear();
    for t in &g.tris {
        let mut l = [[0.0f64; 3]; 3];
        for &v in t {
            for r in 0..3 {
                for c in 0..3 {
                    l[r][c] += lv[v as usize][r][c] / 3.0;
                }
            }
        }
        let x0 = get(&g.rest, t[0] as usize);
        let carry = |v: u32| {
            let e = sub(get(&g.rest, v as usize), x0);
            let e = [e[0] as f64, e[1] as f64, e[2] as f64];
            [(l[0][0] * e[0] + l[0][1] * e[1] + l[0][2] * e[2]) as f32, (l[1][0] * e[0] + l[1][1] * e[1] + l[1][2] * e[2]) as f32, (l[2][0] * e[0] + l[2][1] * e[1] + l[2][2] * e[2]) as f32]
        };
        let expected = [[0.0; 3], carry(t[1]), carry(t[2])];
        let now_t = [get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize)];
        out.push(strain(expected, now_t));
    }
}

impl Report {
    pub fn json(&self) -> String {
        let f = &self.fit;
        let (s, fs) = (&self.strain, &self.fit_strain);
        format!(
            concat!(
                "{{\"vertices\":{},\"triangles\":{},\"slivers\":{},\"strainMax\":{},\"strainP99\":{},\"strainWarn\":{},\"strainFail\":{},",
                "\"strainWarnArea\":{},\"strainFailArea\":{},\"fitStrainMax\":{},\"fitStrainP99\":{},\"fitStrainWarn\":{},\"fitStrainFail\":{},\"fitStrainWarnArea\":{},\"fitStrainFailArea\":{},",
                "\"penetration\":{},\"clearance\":{},\"contact\":{},\"deepest\":{},\"rigidRms\":{},\"detailRatio\":{},",
                "\"rounds\":{},\"probed\":{},\"pushed\":{},\"undone\":{},\"measured\":{},\"checked\":{},\"belowEps\":{},\"inside\":{},\"worst\":{}}}"
            ),
            self.vertices, self.triangles, self.slivers, num(s.max), num(s.p99), num(s.warn), num(s.fail),
            num(s.warn_area), num(s.fail_area), num(fs.max), num(fs.p99), num(fs.warn), num(fs.fail), num(fs.warn_area), num(fs.fail_area),
            num(self.penetration), num(self.clearance), num(self.contact), num(self.deepest), num(self.rigid_rms), num(self.detail_ratio),
            f.rounds, f.probed, f.pushed, f.undone, f.measured, f.checked, f.below_eps, f.inside, num(f.worst)
        )
    }
}

/// a JSON number (an infinity, which JSON lacks, as null)
fn num(x: f32) -> String {
    if x.is_finite() {
        format!("{x}")
    } else {
        "null".into()
    }
}
