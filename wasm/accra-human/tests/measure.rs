//! Measurements, the measurement solve and the plausibility space, against the real pack.

mod common;

use accra_human::measure::{COUNT, NAMES};
use accra_human::morph;
use accra_human::solve;
use accra_human::space::{jacobi, FaceSpace, Space};
use common::{measurer, pack, params};

fn full(p: &accra_human::dna::Params) -> [f32; COUNT] {
    let pk = pack();
    let w = morph::weights(pk, p);
    let mut pos = vec![0.0; 3 * pk.base.n];
    morph::morph(pk, &w, &mut pos);
    measurer().full(&pos)
}

fn table(label: &str, m: &[f32; COUNT]) -> String {
    format!("{label}: ") + &NAMES.iter().zip(m).map(|(n, v)| format!("{n} {:.1}", v * 100.0)).collect::<Vec<_>>().join(", ") + " cm"
}

#[test]
fn both_paths_agree_and_bodies_are_plausible() {
    let pk = pack();
    let mut m = measurer();
    let f = params(r#"{"schemaVersion":1,"body":{"age":30,"sex":0}}"#);
    let male = params(r#"{"schemaVersion":1,"body":{"age":30,"sex":1}}"#);
    let kid = params(r#"{"schemaVersion":1,"body":{"age":8,"sex":0.5,"weight":0.7}}"#);
    for p in [&f, &male, &kid] {
        let a = full(p);
        let b = m.from_weights(&morph::weights(pk, p));
        for i in 0..COUNT {
            assert!(((a[i] - b[i]) / a[i]).abs() < 2e-5, "{}: full {} vs from weights {}", NAMES[i], a[i], b[i]);
        }
    }
    let (mf, mm) = (full(&f), full(&male));
    eprintln!("{}", table("female 30", &mf));
    eprintln!("{}", table("male 30", &mm));
    eprintln!("{}", table("child 8", &full(&kid)));
    // the stature measured is the stature set (crown to sole, the bake's own definition)
    let w = morph::weights(pk, &f);
    assert!((mf[0] - w.stature).abs() / w.stature < 0.005, "{} vs {}", mf[0], w.stature);
    // sexual dimorphism the right way round
    assert!(mm[6] > mf[6], "shoulders");
    assert!(mm[7] > mf[7], "neck");
    assert!(mf[2] < mf[3], "waist under hips");
}

#[test]
fn the_solver_reaches_its_pins() {
    let pk = pack();
    let mut m = measurer();
    let p = params(r#"{"schemaVersion":1,"body":{"age":35,"sex":0.2}}"#);
    let start = m.from_weights(&morph::weights(pk, &p));
    // pins near the person's own (a tailor's numbers): taller, a narrower waist, longer legs and arms, bigger feet
    let i = |n| solve::measure_index(n).unwrap();
    let pins = [
        (i("height"), start[0] * 1.04),
        (i("waist"), start[2] * 0.93),
        (i("hips"), start[3] * 1.03),
        (i("inseam"), start[4] * 1.05),
        (i("armLength"), start[5] * 1.03),
        (i("footLength"), start[10] * 1.04),
    ];
    let t0 = std::time::Instant::now();
    let (q, rep) = solve::solve(pk, &mut m, &p, &pins);
    let ms = t0.elapsed().as_secs_f64() * 1e3;
    eprintln!("solve: {} iterations, {} evaluations, {ms:.1} ms ({}), worst {:.4} %, changed {:?}",
        rep.iterations, rep.evaluations, if cfg!(debug_assertions) { "debug" } else { "release" }, rep.worst * 100.0, rep.changed);
    assert!(rep.converged, "{rep:?}");
    // checked on the full bake, not the solver's own path
    let after = full(&q);
    for &(k, t) in &pins {
        assert!(((after[k] - t) / t).abs() < 1e-3, "{}: {} vs {}", NAMES[k], after[k], t);
    }
    // an unpinned measurement moves only as the pinned ones drag it (chest: under 3 %)
    assert!(((after[1] - start[1]) / start[1]).abs() < 0.03);
}

#[test]
fn an_unreachable_pin_ends_as_close_as_it_can() {
    let pk = pack();
    let mut m = measurer();
    let p = params(r#"{"schemaVersion":1,"body":{"age":35,"sex":0.2}}"#);
    let (_, rep) = solve::solve(pk, &mut m, &p, &[(solve::measure_index("waist").unwrap(), 2.0)]);
    eprintln!("unreachable: waist 200 cm, ended at {:.1} cm, worst {:.1} %", rep.after[2] * 100.0, rep.worst * 100.0);
    assert!(!rep.converged);
    assert!(rep.after[2] > rep.before[2]);
    assert!(rep.changed.iter().all(|(_, _, x)| (-1.0..=1.0).contains(x)));
}

#[test]
fn jacobi_is_accurate_and_deterministic() {
    let n = 12;
    let mut a = vec![0.0f64; n * n];
    for i in 0..n {
        for j in 0..n {
            a[i * n + j] = ((i * 7 + j * 3) % 11) as f64 / 11.0 + ((j * 7 + i * 3) % 11) as f64 / 11.0 + if i == j { 2.0 } else { 0.0 };
        }
    }
    let orig = a.clone();
    let (vals, vecs) = jacobi(&mut a.clone(), n);
    let (vals2, vecs2) = jacobi(&mut a, n);
    assert_eq!(vals, vals2);
    assert_eq!(vecs, vecs2);
    for k in 0..n {
        let v = &vecs[k * n..(k + 1) * n];
        for i in 0..n {
            let av: f64 = (0..n).map(|j| orig[i * n + j] * v[j]).sum();
            assert!((av - vals[k] * v[i]).abs() < 1e-10, "A v = λ v, component {k}");
        }
    }
    assert!(vals.windows(2).all(|w| w[0] >= w[1]));
}

#[test]
fn the_face_space() {
    let pk = pack();
    let fs = FaceSpace::new(pk);
    let s = &fs.space;
    assert_eq!(s.dim, 109);
    assert_eq!(s.samples, 16);
    assert!(s.mahalanobis(&s.mean) < 1e-12);
    let rank = s.eigvals.iter().filter(|&&l| l > 1e-9).count();
    // a DNA made of one preset is inside; one with a control no preset moves, at full strength, is unusual
    let one = params(r#"{"schemaVersion":1,"face":{"presetBlend":[{"presetId":"placeholder-07","weight":1}]}}"#);
    let d_one = s.mahalanobis(&fs.coords(pk, &one));
    let mut odd = s.mean.clone();
    let unused = (0..s.dim).find(|&k| pk.presets.iter().all(|p| p.controls.iter().all(|&(c, _)| c as usize != fs.controls[k])));
    if let Some(k) = unused {
        odd[k] += 1.0;
    } else {
        odd[0] += 3.0;
    }
    let d_odd = s.mahalanobis(&odd);
    let pulled = s.pull(&odd, fs.unusual);
    eprintln!("face space: rank {rank} of {}, first 5 components hold {:.0} %, samples' max d {:.2}, unusual > {:.2}; \
        one preset d {d_one:.2}, an unseen control at 1: d {d_odd:.1}, pulled to {:.2}",
        s.dim, s.explained(5) * 100.0, fs.sample_max, fs.unusual, s.mahalanobis(&pulled));
    assert_eq!(rank, 15, "16 samples span 15 directions");
    assert!(d_one <= fs.sample_max + 1e-9);
    assert!(d_odd > fs.unusual);
    assert!((s.mahalanobis(&pulled) - fs.unusual).abs() < 1e-9);
    // the fit is deterministic
    let again = FaceSpace::new(pk);
    assert_eq!(again.space.eigvecs, s.eigvecs);
    let _ = Space::fit(&[], 1.0); // empty: no panic
}
