//! Expressions (expr.rs, ADR-0010) on the real pack: the carry onto characters, the GPU's lists against the CPU's
//! exact bake, the eyeballs, determinism.

mod common;

use accra_human::json::{self, Json};

fn human_expr() -> accra_human::Human {
    let mut h = common::human_face();
    let text = String::from_utf8(common::read("expressions.json")).unwrap();
    let ans = h.load_expressions(&text, &common::read("expressions.htgt")).expect("load_expressions");
    let a = json::parse(&ans).unwrap();
    // the ARKit 52, the internal 2 (nostrilFlare, breathe), the correctives
    assert_eq!(a.get("shapes").unwrap().arr().unwrap().len(), names().len(), "{ans}");
    assert!(names().len() >= 54);
    assert_eq!(a.get("looks").unwrap().arr().unwrap().len(), 8);
    h
}

fn names() -> Vec<String> {
    let m = json::parse(&String::from_utf8(common::read("expressions.json")).unwrap()).unwrap();
    m.get("shapes").unwrap().arr().unwrap().iter().map(|s| s.get("name").unwrap().str().unwrap().to_string()).collect()
}

fn dna(age: f64, sex: f64) -> String {
    format!(r#"{{"schemaVersion":1,"body":{{"age":{age},"sex":{sex}}}}}"#)
}

fn view(p: *const f32, n: usize) -> Vec<f32> {
    unsafe { std::slice::from_raw_parts(p, n) }.to_vec()
}

struct Carry {
    offsets: Vec<f32>,
    entries: Vec<f32>,
    eyes: Vec<f64>,
    most: f64,
    flags: Vec<u8>,
    seal: Vec<f32>,
    table: Vec<f32>,
    gain: Vec<f64>,
}

fn carry(h: &mut accra_human::Human) -> Carry {
    h.bake();
    let ans = json::parse(&h.expressions().unwrap()).unwrap();
    let n = h.vertex_count() as usize;
    let offsets = view(h.expr_offsets_ptr(), 2 * n);
    let entries = view(h.expr_entries_ptr(), h.expr_entry_floats() as usize);
    let eyes = ans.get("eyes").unwrap().arr().unwrap().iter().map(|x| x.num().unwrap()).collect();
    let gain = ans.get("blinkGain").unwrap().arr().unwrap().iter().map(|x| x.num().unwrap()).collect();
    let seal = view(h.expr_seal_ptr(), accra_human::expr::SEAL_STRIDE * n);
    let table = view(h.expr_seal_table_ptr(), h.expr_seal_table_len() as usize);
    Carry { offsets, entries, eyes, most: ans.get("most").and_then(Json::num).unwrap(), flags: h.eye_flags(), seal, table, gain }
}

/// what the GPU makes of render vertex `r` (stage.ts EXPR_POSITION): the rest plus the lists' moves, an eyeball's
/// vertex turned with it, then the seal
fn gpu_position(c: &Carry, looks: &[accra_human::expr::Look], w: &[f32], p0: &[f32], r: usize) -> [f32; 3] {
    use accra_human::expr::{eye_matrix, eye_turns, seal_point, SEAL_COLS, SEAL_ROWS, SEAL_STRIDE};
    let (start, count) = (c.offsets[2 * r] as usize, c.offsets[2 * r + 1] as usize);
    let mut p = [p0[3 * r], p0[3 * r + 1], p0[3 * r + 2]];
    for e in c.entries[8 * start..8 * (start + count)].chunks_exact(8) {
        for k in 0..3 {
            p[k] += w[e[3] as usize] * e[k];
        }
    }
    let turns = eye_turns(looks, w);
    let m = |s: usize| eye_matrix(turns[s][0], turns[s][1]);
    let ctr = |s: usize| [c.eyes[4 * s] as f32, c.eyes[4 * s + 1] as f32, c.eyes[4 * s + 2] as f32];
    if c.flags[r] > 0 {
        let s = c.flags[r] as usize - 1;
        let (m, o) = (m(s), ctr(s));
        let q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
        for k in 0..3 {
            p[k] = o[k] + m[3 * k] * q[0] + m[3 * k + 1] * q[1] + m[3 * k + 2] * q[2];
        }
    }
    let x = &c.seal[SEAL_STRIDE * r..SEAL_STRIDE * (r + 1)];
    if x[0] > 0.0 {
        let s = x[2] as usize;
        let b = SEAL_ROWS * SEAL_COLS;
        p = seal_point(&c.table[s * b..(s + 1) * b], ctr(s), &m(s), p, x[0], x[1]);
    }
    p
}

fn looks(h: &mut accra_human::Human) -> Vec<accra_human::expr::Look> {
    let text = String::from_utf8(common::read("expressions.json")).unwrap();
    let ans = h.load_expressions(&text, &common::read("expressions.htgt")).unwrap();
    common::seal::looks(&ans)
}

/// a shape's largest move over the render vertices (m)
fn reach(c: &Carry, shape: usize) -> f32 {
    c.entries.chunks_exact(8).filter(|e| e[3] as usize == shape).map(|e| (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]).sqrt()).fold(0.0, f32::max)
}

#[test]
fn carries_onto_characters() {
    let mut h = human_expr();
    let nm = names();
    let jaw = nm.iter().position(|n| n == "jawOpen").unwrap();
    let smile = nm.iter().position(|n| n == "mouthSmileLeft").unwrap();
    let mut seen = Vec::new();
    for (age, sex) in [(30.0, 1.0), (30.0, 0.0), (6.0, 0.5), (1.0, 0.5), (80.0, 0.0)] {
        assert!(json::parse(&h.set_dna(&dna(age, sex))).unwrap().get("ok") == Some(&Json::Bool(true)));
        let t = std::time::Instant::now();
        let c = carry(&mut h);
        let ms = t.elapsed().as_secs_f64() * 1e3;
        let (j, s) = (reach(&c, jaw), reach(&c, smile));
        println!("age {age} sex {sex}: {} entries, most {}, jawOpen {:.1} mm, smile {:.1} mm, eyes {:?}, blink gain {:?}, {ms:.1} ms", c.entries.len() / 8, c.most, j * 1e3, s * 1e3, c.eyes, c.gain);
        assert!(c.gain.iter().all(|&g| g > 0.5 && g < 3.0), "blink gain {:?}", c.gain);
        assert!(c.most <= 64.0, "a vertex's list is longer than the shader reads");
        assert!(j > 0.005 && j < 0.05, "jawOpen moves {j} m");
        // the eyeballs: about 12 mm, the left at +x, level with each other
        for side in 0..2 {
            let r = c.eyes[4 * side + 3];
            assert!(r > 0.009 && r < 0.018, "eye radius {r}");
        }
        assert!(c.eyes[0] > 0.0 && c.eyes[4] < 0.0 && (c.eyes[1] - c.eyes[5]).abs() < 0.002, "{:?}", c.eyes);
        seen.push((age, j));
    }
    // a small child's jaw drops less far than an adult's (the carry scales with the face)
    let adult = seen[0].1;
    let baby = seen[3].1;
    assert!(baby < 0.85 * adult, "baby {baby}, adult {adult}");
}

#[test]
fn carry_is_deterministic() {
    let mut h = human_expr();
    h.set_dna(&dna(41.0, 0.3));
    let a = carry(&mut h);
    let b = carry(&mut h);
    assert_eq!(a.offsets, b.offsets);
    assert!(a.entries.iter().zip(&b.entries).all(|(x, y)| x.to_bits() == y.to_bits()) && a.entries.len() == b.entries.len());
}

/// the GPU's sum (position + Σ w·move, normalize(normal + Σ w·normal change)) against the CPU's exact bake of the
/// same expression (positions moved, normals made anew)
#[test]
fn lists_match_the_exact_bake() {
    let mut h = human_expr();
    let lk = looks(&mut h);
    let nm = names();
    h.set_dna(&dna(35.0, 0.6));
    let c = carry(&mut h);
    let n = h.vertex_count() as usize;
    let p0 = view(h.position_ptr(), 3 * n);
    // (the stage's normals at rest: as the seal leaves the lids, worker.ts)
    h.pose_expression(&[]).unwrap();
    let n0 = view(h.normal_ptr(), 3 * n);
    // (a part's render vertex has no face region: by the eyes, not an eyeball, a lash)
    let regions = h.face_regions();
    let id = |s: &str| nm.iter().position(|n| n == s).unwrap();
    let cases: Vec<(&str, Vec<(usize, f32)>)> = vec![
        ("jawOpen", vec![(id("jawOpen"), 1.0)]),
        ("blink", vec![(id("eyeBlinkLeft"), 1.0), (id("eyeBlinkRight"), 1.0)]),
        ("smile + squint", vec![(id("mouthSmileLeft"), 0.8), (id("mouthSmileRight"), 0.8), (id("cheekSquintLeft"), 0.5), (id("cheekSquintRight"), 0.5)]),
        ("pucker", vec![(id("mouthPucker"), 1.0)]),
        ("smile at 0.5", vec![(id("mouthSmileLeft"), 0.5)]),
        ("half blink", vec![(id("eyeBlinkLeft"), 0.5), (id("eyeBlinkRight"), 0.5)]),
        ("look up and in", vec![(id("eyeLookUpLeft"), 1.0), (id("eyeLookInLeft"), 0.7), (id("eyeLookUpRight"), 1.0), (id("eyeLookOutRight"), 0.7)]),
        ("look up and in, half shut", vec![(id("eyeLookUpLeft"), 1.0), (id("eyeLookInLeft"), 0.7), (id("eyeLookUpRight"), 1.0), (id("eyeLookOutRight"), 0.7), (id("eyeBlinkLeft"), 0.5), (id("eyeBlinkRight"), 0.5)]),
    ];
    for (what, ws) in cases {
        let mut w = vec![0.0f32; nm.len()];
        for &(k, x) in &ws {
            w[k] = x;
        }
        h.bake_expression(&w).unwrap();
        let p1 = view(h.position_ptr(), 3 * n);
        let n1 = view(h.normal_ptr(), 3 * n);
        let (mut worst_p, mut moved) = (0.0f32, 0usize);
        let (mut degs, mut lid_degs, mut crease_degs, mut lash_degs) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        // the lids: the seal moves them after the lists (the GPU keeps the lists' normals there; the bake makes them anew)
        let near_eye = |r: usize| {
            (0..2).any(|s| {
                let d = (0..3).map(|k| (p0[3 * r + k] as f64 - c.eyes[4 * s + k]).powi(2)).sum::<f64>().sqrt();
                d < c.eyes[4 * s + 3] + 0.008
            })
        };
        for r in 0..n {
            let (start, count) = (c.offsets[2 * r] as usize, c.offsets[2 * r + 1] as usize);
            let p = gpu_position(&c, &lk, &w, &p0, r);
            let mut q = [n0[3 * r], n0[3 * r + 1], n0[3 * r + 2]];
            for e in c.entries[8 * start..8 * (start + count)].chunks_exact(8) {
                let x = w[e[3] as usize];
                for k in 0..3 {
                    q[k] += x * e[4 + k];
                }
            }
            // (a held vertex's sum rolled with its direction from the eyeball's centre, rest to now)
            let x = &c.seal[3 * r..3 * r + 3];
            if x[0] > 0.0 {
                let s = x[2] as usize;
                let o = [c.eyes[4 * s] as f32, c.eyes[4 * s + 1] as f32, c.eyes[4 * s + 2] as f32];
                let u = |a: [f32; 3]| {
                    let d = [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
                    let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
                    [d[0] / l, d[1] / l, d[2] / l]
                };
                q = accra_human::expr::roll(u([p0[3 * r], p0[3 * r + 1], p0[3 * r + 2]]), u(p), q);
            }
            let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt();
            let dp = ((p[0] - p1[3 * r]).powi(2) + (p[1] - p1[3 * r + 1]).powi(2) + (p[2] - p1[3 * r + 2]).powi(2)).sqrt();
            worst_p = worst_p.max(dp);
            // (an eyeball's normal turns with it: not compared)
            if count > 0 && c.flags[r] == 0 {
                moved += 1;
                let cos = ((q[0] * n1[3 * r] + q[1] * n1[3 * r + 1] + q[2] * n1[3 * r + 2]) / l).clamp(-1.0, 1.0);
                // a crease opening (one of the shapes turns the normal past 60°, as the mouth's corner under a smile):
                // its normal swings most at the shape's start, which a sum of changes can't follow
                let crease = c.entries[8 * start..8 * (start + count)].chunks_exact(8).any(|e| {
                    let m = [n0[3 * r] + e[4], n0[3 * r + 1] + e[5], n0[3 * r + 2] + e[6]];
                    let l = (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]).sqrt();
                    w[e[3] as usize] != 0.0 && m[0] * n0[3 * r] + m[1] * n0[3 * r + 1] + m[2] * n0[3 * r + 2] < 0.5 * l
                });
                let deg = cos.acos().to_degrees();
                if near_eye(r) && regions[r] == 255 {
                    lash_degs.push(deg);
                } else if near_eye(r) {
                    lid_degs.push(deg);
                } else if crease {
                    crease_degs.push(deg);
                } else {
                    degs.push(deg);
                }
            }
        }
        degs.sort_by(|a, b| a.total_cmp(b));
        lid_degs.sort_by(|a, b| a.total_cmp(b));
        let q = |p: f64| if degs.is_empty() { 0.0 } else { degs[((degs.len() - 1) as f64 * p) as usize] };
        let lq = |p: f64| if lid_degs.is_empty() { 0.0 } else { lid_degs[((lid_degs.len() - 1) as f64 * p) as usize] };
        let worst_deg = q(1.0);
        let crease = crease_degs.iter().copied().fold(0.0f32, f32::max);
        let over = |v: &[f32], x: f32| v.iter().filter(|&&d| d > x).count();
        println!("{what}: {moved} render vertices, positions within {:.4} mm, normals: median {:.3}°, p99 {:.2}°, worst {worst_deg:.2}°; {} in creases, worst {crease:.2}°; the lids' {}: over 45° {}, over 90° {}, worst {:.2}°; the lashes' worst {:.2}°", worst_p * 1e3, q(0.5), q(0.99), crease_degs.len(), lid_degs.len(), over(&lid_degs, 45.0), over(&lid_degs, 90.0), lq(1.0), lash_degs.iter().copied().fold(0.0f32, f32::max));
        assert!(worst_p < 1e-5, "{what}: positions off by {worst_p}");
        // one shape at 1 is exact; a part of one, or a mix, is the sum of the changes: close but for the creases
        if ws.len() == 1 && ws[0].1 == 1.0 {
            assert!(worst_deg < 0.05, "{what}: normals off by {worst_deg}°");
        } else {
            assert!(q(0.99) < 8.0 && worst_deg < 25.0, "{what}: normals off by {worst_deg}° (p99 {}°)", q(0.99));
        }
        // a crease: a few vertices, off less than half its turn (ADR-0010: the mouth's corners, 36° at half a smile)
        assert!(crease_degs.len() < 40 && crease < 45.0, "{what}: {} crease vertices, off by up to {crease}°", crease_degs.len());
        // the lids (their skin; the lashes are cards till Phase 8's strands): one shape at 1 is exact, the seal and the
        // roll round the eyeball included; a part blink is not a straight line (the margin crumples on the eyeball
        // by the corners: half shut, 6 of 828 off more than 45°; with a look, 12, 3 past 90°). ADR-0010: the stage's
        // normals made from the moved positions is the cure
        if ws.iter().all(|&(_, x)| x == 1.0) && ws.iter().all(|&(k, _)| nm[k].starts_with("eyeBlink") || nm[k] == "jawOpen" || nm[k] == "mouthPucker") {
            assert!(lq(1.0) < 1.0, "{what}: the lids' normals off by {}°", lq(1.0));
        }
        assert!(50 * over(&lid_degs, 45.0) <= lid_degs.len() && 200 * over(&lid_degs, 90.0) <= lid_degs.len(), "{what}: the lids: {} over 45°, {} over 90° of {}", over(&lid_degs, 45.0), over(&lid_degs, 90.0), lid_degs.len());
    }
}

/// the lips' seal (ADR-0010): at rest and at Neutral (expressions.json `lips.closedAt`, the always-on shapes at 1) the
/// lower lip passes the upper as seen from below, the front and above (`lip_open`, the wrap's slit_open) at every
/// column the upper lip's band reaches, on an adult of each sex, a child, a baby and an old face: the corners shut
#[test]
fn lips_meet_at_rest_and_neutral() {
    let mut h = human_expr();
    let text = String::from_utf8(common::read("expressions.json")).unwrap();
    let m = json::parse(&text).unwrap();
    let shapes = m.get("shapes").unwrap().arr().unwrap();
    let nm = names();
    let id = |n: &str| nm.iter().position(|x| x == n).unwrap_or_else(|| panic!("no shape {n}"));
    let lips = m.get("lips").expect("expressions.json has no lips");
    let tri = |k: &str| -> Vec<[u32; 3]> {
        let a = lips.get(k).unwrap().arr().unwrap();
        a.iter().map(|t| { let t = t.arr().unwrap(); [0, 1, 2].map(|i| t[i].num().unwrap() as u32) }).collect()
    };
    let (cols, upper) = (tri("columns"), tri("upper"));
    let margin = lips.get("marginM").and_then(Json::num).unwrap() as f32;
    let sets: Vec<Vec<f32>> = lips.get("closedAt").unwrap().arr().unwrap().iter().map(|set| {
        let mut w = vec![0.0f32; nm.len()];
        for (k, v) in set.obj().unwrap() {
            w[id(k)] = v.num().unwrap() as f32;
        }
        for (i, s) in shapes.iter().enumerate() {
            if s.get("always") == Some(&Json::Bool(true)) {
                w[i] = 1.0;
            }
        }
        for (i, s) in shapes.iter().enumerate() {
            if let Some(p) = s.get("of").and_then(Json::arr) {
                w[i] = w[id(p[0].str().unwrap())] * w[id(p[1].str().unwrap())];
            }
        }
        w
    }).collect();
    assert_eq!(sets.len(), 2, "closedAt: rest and Neutral");
    assert!(sets[0][id(lips.get("seal").unwrap().str().unwrap())] == 1.0, "the seal is always on");
    // a body vertex's first render vertex
    let topo = accra_human::bake::Topology::new(common::pack());
    let mut render = vec![u32::MAX; topo.src.len()];
    for (r, &v) in topo.src.iter().enumerate().rev() {
        render[v as usize] = r as u32;
    }
    for (age, sex) in [(30.0, 1.0), (30.0, 0.0), (7.0, 0.5), (1.0, 0.5), (75.0, 0.0)] {
        assert!(json::parse(&h.set_dna(&dna(age, sex))).unwrap().get("ok") == Some(&Json::Bool(true)));
        h.bake();
        let ans = json::parse(&h.expressions().unwrap()).unwrap();
        let s = ans.get("scale").and_then(Json::num).unwrap_or(1.0) as f32;
        let gains: Vec<f64> = ans.get("lipColumns").unwrap().arr().unwrap().iter().map(|c| c.arr().unwrap()[1].num().unwrap()).collect();
        assert_eq!(gains.len(), cols.len());
        assert!(gains.iter().all(|&g| (0.0..=4.0).contains(&g)), "lip gains {gains:?}");
        let n = h.vertex_count() as usize;
        for (k, w) in sets.iter().enumerate() {
            h.pose_expression(w).unwrap();
            let p = view(h.position_ptr(), 3 * n);
            let at = |v: usize| { let r = render[v] as usize; [p[3 * r], p[3 * r + 1], p[3 * r + 2]] };
            // (a corner's column, its vertices the upper band's too, meets by the mesh)
            let open: Vec<f32> = cols.iter().filter(|c| !c.iter().any(|v| upper.iter().any(|t| t.contains(v)))).filter_map(|c| accra_human::expr::lip_open(&upper, c, at)).collect();
            let worst = open.iter().copied().fold(f32::NEG_INFINITY, f32::max);
            println!("age {age} sex {sex} {}: {} of {} columns (but the corners), the most open {:+.3} mm (the margin {:.3} mm), gains {:?}",
                ["rest", "Neutral"][k], open.len(), cols.len(), worst * 1e3, margin * s * 1e3, gains.iter().map(|g| (g * 100.0).round() / 100.0).collect::<Vec<_>>());
            assert!(open.len() + 2 == cols.len(), "the upper lip's band misses {} columns", cols.len() - 2 - open.len());
            // shut: the lower lip past the upper at every column by a fifth of the margin at least (expr.rs LIP_LEAST;
            // a hair less, the column's inner vertices taking a gain between their column's and the next)
            assert!(worst <= -0.15 * margin * s, "age {age} sex {sex} {}: a column open {:.3} mm", ["rest", "Neutral"][k], worst * 1e3);
        }
    }
}
