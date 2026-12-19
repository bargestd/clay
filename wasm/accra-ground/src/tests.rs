//! The ground on a made-up map (slopes, a hill, a cutting, a sculpted block, a road bed). That it is what the TypeScript
//! gave is proved over the real city by tools/terrain; these hold what must be true of it whatever the map.
use crate::drape::{On, Pieces, Scratch};
use crate::terrain::{Bed, Grid, Sculpt, Terrain, BED_N, MESH_STEP, SCULPT_P};

fn land() -> Terrain {
    let hill = |w: usize, h: usize, res: f64| (0..w * h).map(|k| {
        let (x, y) = ((k % w) as f64 * res, (k / w) as f64 * res);
        (20000.0 + x * 1.5 + 900.0 * (x / 170.0).sin() * (y / 230.0).cos()) as u16
    }).collect::<Vec<u16>>();
    let detail = Grid::new(hill(96, 96, 31.25), 96, 96, &[0.0, 0.0, 3000.0, 3000.0], 31.25);
    let ring = Grid::new(hill(128, 128, 62.5), 128, 128, &[-2500.0, -2500.0, 5500.0, 5500.0], 62.5);
    Terrain::new(detail, ring, -100.0, 0.01)
}

fn area(p: &[f64]) -> f64 {
    let n = p.len() / 2;
    (0..n).map(|i| { let j = (i + 1) % n; p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1] }).sum::<f64>() / 2.0
}

#[test]
fn drawn_is_flat_on_a_cell_and_meets_its_corners() {
    let t = land();
    let (x, y) = (200.0 * MESH_STEP, 3000.0 - 150.0 * MESH_STEP);
    assert!((t.drawn(None, x, y, false) - t.bare_at(x, y)).abs() < 1e-9);
    let (a, b) = (t.drawn(None, x, y, false), t.drawn(None, x + MESH_STEP, y, false));
    assert!((t.drawn(None, x + MESH_STEP / 2.0, y, false) - (a + b) / 2.0).abs() < 1e-9);
}

#[test]
fn a_bed_lifts_its_own_chunk_alone() {
    let t = land();
    let mut b = Bed::new(0.0, 3000.0, 6, 6);
    b.set(2, 3, Some(vec![0.25; BED_N * BED_N].into()));
    // (chunk 2 east, 3 north: its middle)
    let (x, y) = (1250.0, 1750.0);
    assert!((t.drawn(Some(&b), x, y, false) - t.drawn(None, x, y, false) - 0.25).abs() < 1e-9);
    assert_eq!(t.drawn(Some(&b), x + 500.0, y, false), t.drawn(None, x + 500.0, y, false));
    assert_eq!(b.count(), 1);
    b.set(2, 3, None);
    b.set(1, 1, Some(vec![0.5; BED_N * BED_N].into()));
    assert_eq!((b.count(), b.tile(2, 3).is_none(), b.corner(2 * 64 + 5, 2 * 64 + 5)), (1, true, 0.0));
}

#[test]
fn sculpting_is_added_and_taken_away() {
    let mut t = land();
    let was = t.height_at(1250.0, 1750.0);
    let mut s = Sculpt::new(0.0, 0.0, 500.0, 6, 6);
    s.set(2, 3, Some(vec![-1.5; SCULPT_P * SCULPT_P].into()));
    t.sculpt = Some(s);
    assert!((t.height_at(1250.0, 1750.0) - was + 1.5).abs() < 1e-9);
    assert_eq!(t.unsculpted_at(1250.0, 1750.0), was);
    assert_eq!((t.sculpt.as_ref().unwrap().up, t.sculpt.as_ref().unwrap().down), (0.0, 1.5));
    t.sculpt.as_mut().unwrap().set(2, 3, None);
    assert_eq!(t.height_at(1250.0, 1750.0), was);
}

#[test]
fn heights_made_again_once_the_map_changes() {
    let mut t = land();
    let (x, y) = (1250.0, 1750.0);
    let was = t.drawn(None, x, y, false);
    for v in t.detail.data.iter_mut() { *v += 100; }
    t.forget();
    assert!((t.drawn(None, x, y, false) - was - 1.0).abs() < 1e-6);
}

#[test]
fn pieces_cover_the_surface_and_lie_on_the_ground() {
    let t = land();
    let on = On { t: &t, bed: None, fine: false, high: false };
    let p = [900.0, 1100.0, 1090.0, 1120.0, 1080.0, 1215.0, 905.0, 1190.0];
    let (mut out, mut s) = (Pieces::default(), Scratch::default());
    on.drape(&p, 3, 4, &mut out, &mut s);
    let (mut sum, mut k0) = (0.0, 0usize);
    assert!(out.end.len() > 1);
    for &e in &out.end {
        let q = &out.v[k0..e as usize];
        k0 = e as usize;
        sum += area(q);
        // (a piece's middle, on its fan's plane, against the ground there)
        let h = |i: usize| t.drawn(None, q[2 * i], q[2 * i + 1], false);
        let (cx, cy) = ((q[0] + q[2] + q[4]) / 3.0, (q[1] + q[3] + q[5]) / 3.0);
        let d = (h(0) + h(1) + h(2)) / 3.0 - t.drawn(None, cx, cy, false);
        assert!(d > -0.0021 && d < 0.0051, "{d}");
    }
    assert!((sum - area(&p)).abs() < 1e-6 * area(&p));
}

#[test]
fn a_line_is_broken_in_order() {
    let t = land();
    let on = On { t: &t, bed: None, fine: false, high: false };
    let mut ts = Vec::new();
    on.line(400.0, 500.0, 1300.0, 900.0, &mut ts);
    assert!(ts.len() > 10 && ts.windows(2).all(|w| w[0] < w[1]) && ts[0] > 0.0 && ts[ts.len() - 1] < 1.0);
}
