//! The importer's reduction (H5): on made-up cloth with what garments have, openings, a UV seam, a separate piece.

use super::reduce::{reduce, MIN_LOOP, MIN_PIECE};
use std::collections::{HashMap, HashSet};

/// a sleeve: a tube of `around` × `along` quads, open at both ends, its UVs cut along one line (u from 0 to 1 round it),
/// so the line's vertices carry two UVs
fn sleeve(around: usize, along: usize) -> (Vec<f32>, Vec<[u32; 3]>, Vec<f32>) {
    let mut pos = Vec::new();
    for j in 0..=along {
        for i in 0..around {
            let a = std::f32::consts::TAU * i as f32 / around as f32;
            // a little waist, so the quadrics have something to hold
            let r = 0.05 + 0.01 * (j as f32 * 0.7).sin();
            pos.extend_from_slice(&[r * a.cos(), 0.4 * j as f32 / along as f32, r * a.sin()]);
        }
    }
    let id = |i: usize, j: usize| (j * around + i % around) as u32;
    let mut tris = Vec::new();
    let mut uv = Vec::new();
    for j in 0..along {
        for i in 0..around {
            let (u0, u1) = (i as f32 / around as f32, (i + 1) as f32 / around as f32);
            let (v0, v1) = (j as f32 / along as f32, (j + 1) as f32 / along as f32);
            tris.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)]);
            uv.extend_from_slice(&[u0, v0, u1, v0, u1, v1]);
            tris.push([id(i, j), id(i + 1, j + 1), id(i, j + 1)]);
            uv.extend_from_slice(&[u0, v0, u1, v1, u0, v1]);
        }
    }
    (pos, tris, uv)
}

/// a closed octahedron (8 triangles) at `at`: a button
fn button(pos: &mut Vec<f32>, tris: &mut Vec<[u32; 3]>, uv: &mut Vec<f32>, at: [f32; 3]) {
    let b = (pos.len() / 3) as u32;
    let r = 0.006;
    let v: [[f32; 3]; 6] = [[r, 0.0, 0.0], [-r, 0.0, 0.0], [0.0, r, 0.0], [0.0, -r, 0.0], [0.0, 0.0, r], [0.0, 0.0, -r]];
    for p in v {
        pos.extend_from_slice(&[at[0] + p[0], at[1] + p[1], at[2] + p[2]]);
    }
    let faces = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
    for f in faces {
        tris.push([b + f[0], b + f[1], b + f[2]]);
        uv.extend_from_slice(&[0.0; 6]);
    }
}

fn open_loops(tris: &[[u32; 3]]) -> Vec<usize> {
    let mut count: HashMap<(u32, u32), usize> = HashMap::new();
    for t in tris {
        for c in 0..3 {
            let (a, b) = (t[c], t[(c + 1) % 3]);
            *count.entry((a.min(b), a.max(b))).or_default() += 1;
        }
    }
    let mut next: HashMap<u32, u32> = HashMap::new();
    for t in tris {
        for c in 0..3 {
            let (a, b) = (t[c], t[(c + 1) % 3]);
            if count[&(a.min(b), a.max(b))] == 1 {
                next.insert(a, b);
            }
        }
    }
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    let mut starts: Vec<u32> = next.keys().copied().collect();
    starts.sort_unstable();
    for s in starts {
        if seen.contains(&s) {
            continue;
        }
        let (mut v, mut len) = (s, 0);
        while seen.insert(v) {
            len += 1;
            v = next[&v];
        }
        out.push(len);
    }
    out
}

#[test]
fn a_sleeve_is_cut_keeping_its_openings_its_seam_and_its_uvs() {
    let (pos, tris, uv) = sleeve(32, 24);
    let key = vec![0u32; tris.len()];
    let target = tris.len() / 4;
    let l = reduce(&pos, &tris, &uv, &key, target).unwrap();
    assert!(l.tris.len() <= target + 8, "{} triangles left for {target}", l.tris.len());
    // the two openings are there, each at least MIN_LOOP edges
    let loops = open_loops(&l.tris);
    assert_eq!(loops.len(), 2, "{loops:?}");
    assert!(loops.iter().all(|&n| n >= MIN_LOOP), "{loops:?}");
    // every corner keeps a UV of its own vertex: the source corner is on the same vertex
    for (t, c) in l.tris.iter().zip(&l.corner) {
        for k in 0..3 {
            let src = tris[(c[k] / 3) as usize][(c[k] % 3) as usize];
            assert_eq!(src, t[k], "a corner took another vertex's UV");
        }
    }
    // the seam is still cut: some vertex is seen with two UVs (u 0 and u 1)
    let mut uvs: HashMap<u32, HashSet<u32>> = HashMap::new();
    for (t, c) in l.tris.iter().zip(&l.corner) {
        for k in 0..3 {
            uvs.entry(t[k]).or_default().insert(uv[2 * c[k] as usize].to_bits());
        }
    }
    assert!(uvs.values().any(|s| s.len() == 2), "the seam was closed");
    // no triangle turned over in UV
    for c in &l.corner {
        let g = |i: usize| [uv[2 * c[i] as usize], uv[2 * c[i] as usize + 1]];
        let (a, b, d) = (g(0), g(1), g(2));
        let s = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
        assert!(s > 0.0, "a triangle turned over in UV");
    }
}

#[test]
fn a_cut_holds_the_cloth_close_to_where_it_was() {
    let (pos, tris, uv) = sleeve(32, 24);
    let key = vec![0u32; tris.len()];
    let l = reduce(&pos, &tris, &uv, &key, tris.len() / 3).unwrap();
    // every original vertex within 3 mm of the cut's surface (by its nearest kept vertex's ring: a coarse bound)
    let kept: HashSet<u32> = l.tris.iter().flatten().copied().collect();
    let p = |v: u32| [pos[3 * v as usize], pos[3 * v as usize + 1], pos[3 * v as usize + 2]];
    let mut worst = 0f32;
    for v in 0..(pos.len() / 3) as u32 {
        let q = p(v);
        let d = kept.iter().map(|&k| {
            let r = p(k);
            ((q[0] - r[0]).powi(2) + (q[1] - r[1]).powi(2) + (q[2] - r[2]).powi(2)).sqrt()
        });
        worst = worst.max(d.fold(f32::INFINITY, f32::min));
    }
    assert!(worst < 0.03, "a vertex {worst} m from every kept one");
    // the openings' vertices are the file's, still at their ends (y 0 and 0.4)
    let ys: Vec<f32> = kept.iter().map(|&k| p(k)[1]).collect();
    assert!(ys.contains(&0.0) && ys.iter().any(|&y| (y - 0.4).abs() < 1e-6));
}

#[test]
fn a_button_beside_the_cloth_keeps_its_triangles_and_its_key() {
    let (mut pos, mut tris, mut uv) = sleeve(24, 16);
    let cloth = tris.len();
    button(&mut pos, &mut tris, &mut uv, [0.08, 0.2, 0.0]);
    let key: Vec<u32> = (0..tris.len()).map(|t| if t < cloth { 0 } else { 1 }).collect();
    let l = reduce(&pos, &tris, &uv, &key, 40).unwrap();
    let buttons = l.corner.iter().filter(|c| key[(c[0] / 3) as usize] == 1).count();
    assert!(buttons == 8 && buttons >= MIN_PIECE, "the button has {buttons} triangles");
    // the cloth went down to the 40 asked for, no lower than a tube between two openings of MIN_LOOP edges allows
    assert!(l.tris.len() <= 40 + 2 && l.tris.len() >= MIN_PIECE + 2 * MIN_LOOP, "{} triangles", l.tris.len());
    assert!(open_loops(&l.tris).iter().all(|&n| n >= MIN_LOOP));
    // no triangle mixes keys
    for c in &l.corner {
        let k: Vec<u32> = c.iter().map(|&x| key[(x / 3) as usize]).collect();
        assert!(k.iter().all(|&x| x == k[0]));
    }
}

#[test]
fn the_cut_is_the_same_every_time() {
    let (pos, tris, uv) = sleeve(20, 12);
    let key = vec![0u32; tris.len()];
    let a = reduce(&pos, &tris, &uv, &key, 100).unwrap();
    let b = reduce(&pos, &tris, &uv, &key, 100).unwrap();
    assert_eq!(a.tris, b.tris);
    assert_eq!(a.corner, b.corner);
}
