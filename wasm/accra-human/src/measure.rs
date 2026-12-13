//! The body's measurements (tools/human/measures.py defines them on the base; `measures.json` in the pack): rings
//! of fixed (edge, t) crossings for girths, measured as the convex hull's perimeter in the ring's plane, and paths
//! through points (vertices or vertex centroids) for lengths. Two ways in:
//! - `full`: from a bake's base-vertex positions (what the editor shows);
//! - `from_weights`: from target weights alone, morphing only the few hundred vertices the measurements touch, for
//!   the solver (measurements are distances, so the floor drops out and the scale multiplies).
//! Both use the same definitions, in the same order, so they agree to float rounding.

use std::rc::Rc;
use crate::json::{self, Json};
use crate::morph::Weights;
use crate::pack::{Pack, PackError};

/// the DNA's MeasurementPins, in the schema's order
pub const NAMES: [&str; 11] = [
    "height", "chest", "waist", "hips", "inseam", "armLength", "shoulderWidth", "neck", "headCircumference", "handLength",
    "footLength",
];
pub const COUNT: usize = NAMES.len();

#[derive(Clone)]
enum Def {
    /// the height from the first point down to the second
    Drop(usize, usize),
    /// a path's length through points
    Path(Vec<usize>),
    /// a ring (edges into `ring_edges`) in the plane spanned by u and v
    Ring { edges: std::ops::Range<usize>, u: [f64; 3], v: [f64; 3] },
}

#[derive(Clone)]
pub struct Measurer {
    // (the measures' tables are the pack's, one copy a worker shared by every person forked there, Rc: 4.9 MB a person
    // before, Adam 13 Dec 2026; the scratch is each person's)
    /// per point: its vertex slots (into `verts`), averaged
    points: Rc<Vec<Vec<u32>>>,
    defs: Rc<Vec<Def>>,
    /// (slot a, slot b, t)
    ring_edges: Rc<Vec<(u32, u32, f32)>>,
    /// the vertices the measurements touch, sorted, and their base positions
    pub verts: Rc<Vec<u32>>,
    base: Rc<Vec<f32>>,
    /// per target touching any of them: (target id, rows of (slot, delta))
    rows: Rc<Vec<(u32, Vec<(u32, [f32; 3])>)>>,
    scratch: Vec<f32>,
}

fn bad(what: &'static str) -> PackError {
    PackError::Json(what)
}

impl Measurer {
    pub fn new(pack: &Pack, text: &str) -> Result<Measurer, PackError> {
        let m = json::parse(text)?;
        let n = pack.base.n;
        let mut want: Vec<u32> = Vec::new();
        let vertex = |x: &Json| -> Result<u32, PackError> {
            let v = x.num().ok_or(bad("a measure's vertex"))?;
            if v < 0.0 || v as usize >= n {
                return Err(bad("a measure's vertex is past the base"));
            }
            Ok(v as u32)
        };
        // points by name, in the file's order
        let mut point_names: Vec<String> = Vec::new();
        let mut point_verts: Vec<Vec<u32>> = Vec::new();
        for (k, list) in m.get("points").and_then(Json::obj).ok_or(bad("measures.points"))? {
            let vs = list.arr().ok_or(bad("a point's vertices"))?.iter().map(vertex).collect::<Result<Vec<_>, _>>()?;
            if vs.is_empty() {
                return Err(bad("a point without vertices"));
            }
            want.extend(&vs);
            point_names.push(k.clone());
            point_verts.push(vs);
        }
        let point = |name: &str| point_names.iter().position(|p| p == name).ok_or(bad("a length names an unknown point"));
        let mut raw_rings: Vec<(Vec<(u32, u32, f32)>, [f64; 3], [f64; 3])> = Vec::new();
        let mut defs = Vec::with_capacity(COUNT);
        let lengths = m.get("lengths").ok_or(bad("measures.lengths"))?;
        let rings = m.get("rings").ok_or(bad("measures.rings"))?;
        for name in NAMES {
            if let Some(l) = lengths.get(name) {
                let path = l.get("path").and_then(Json::arr).ok_or(bad("a length's path"))?;
                let ids = path.iter().map(|p| point(p.str().unwrap_or(""))).collect::<Result<Vec<_>, _>>()?;
                defs.push(match (l.get("how").and_then(Json::str), ids.len()) {
                    (Some("y"), 2) => Def::Drop(ids[0], ids[1]),
                    (Some("3d"), k) if k >= 2 => Def::Path(ids),
                    _ => return Err(bad("a length's kind")),
                });
            } else if let Some(r) = rings.get(name) {
                let mut edges = Vec::new();
                for e in r.get("edges").and_then(Json::arr).ok_or(bad("a ring's edges"))? {
                    let e = e.arr().filter(|e| e.len() == 3).ok_or(bad("a ring edge"))?;
                    let (a, b) = (vertex(&e[0])?, vertex(&e[1])?);
                    want.push(a);
                    want.push(b);
                    edges.push((a, b, e[2].num().ok_or(bad("a ring edge's t"))? as f32));
                }
                let axis = |k: &'static str| -> Result<[f64; 3], PackError> {
                    let a = r.get(k).and_then(Json::arr).filter(|a| a.len() == 3).ok_or(bad("a ring's axis"))?;
                    Ok([a[0].num().unwrap_or(0.0), a[1].num().unwrap_or(0.0), a[2].num().unwrap_or(0.0)])
                };
                raw_rings.push((edges, axis("u")?, axis("v")?));
                defs.push(Def::Ring { edges: 0..0, u: [0.0; 3], v: [0.0; 3] }); // filled below
            } else {
                return Err(bad("a measurement is not defined"));
            }
        }
        want.sort_unstable();
        want.dedup();
        let slot = |v: u32| want.binary_search(&v).unwrap() as u32;
        let points = point_verts.iter().map(|vs| vs.iter().map(|&v| slot(v)).collect()).collect();
        let mut ring_edges = Vec::new();
        let mut rr = raw_rings.into_iter();
        for d in defs.iter_mut() {
            if let Def::Ring { edges, u, v } = d {
                let (es, uu, vv) = rr.next().unwrap();
                let start = ring_edges.len();
                ring_edges.extend(es.iter().map(|&(a, b, t)| (slot(a), slot(b), t)));
                *edges = start..ring_edges.len();
                *u = uu;
                *v = vv;
            }
        }
        // each target's deltas at the measured vertices
        let mut is = vec![u32::MAX; n];
        for (s, &v) in want.iter().enumerate() {
            is[v as usize] = s as u32;
        }
        let mut rows = Vec::new();
        for t in 0..pack.targets.len() {
            let tg = pack.target(t);
            let mut r = Vec::new();
            for k in 0..tg.count {
                let s = is[tg.index(k)];
                if s != u32::MAX {
                    r.push((s, tg.delta(k)));
                }
            }
            if !r.is_empty() {
                rows.push((t as u32, r));
            }
        }
        let base = want.iter().flat_map(|&v| pack.base.pos[3 * v as usize..3 * v as usize + 3].iter().copied()).collect();
        let scratch = vec![0.0; 3 * want.len()];
        Ok(Measurer { points: Rc::new(points), defs: Rc::new(defs), ring_edges: Rc::new(ring_edges), verts: Rc::new(want), base: Rc::new(base), rows: Rc::new(rows), scratch })
    }

    /// measurements (m) from base-vertex positions (3 per base vertex, as the bake leaves them)
    pub fn full(&mut self, pos: &[f32]) -> [f32; COUNT] {
        for (s, &v) in self.verts.iter().enumerate() {
            self.scratch[3 * s..3 * s + 3].copy_from_slice(&pos[3 * v as usize..3 * v as usize + 3]);
        }
        self.measure(1.0)
    }

    /// measurements (m) from target weights alone: the measured vertices morphed, times the scale
    pub fn from_weights(&mut self, w: &Weights) -> [f32; COUNT] {
        self.scratch.copy_from_slice(&self.base);
        for (t, rows) in self.rows.iter() {
            let wt = w.w[*t as usize];
            if wt == 0.0 {
                continue;
            }
            for (s, d) in rows {
                let s = *s as usize;
                self.scratch[3 * s] += wt * d[0];
                self.scratch[3 * s + 1] += wt * d[1];
                self.scratch[3 * s + 2] += wt * d[2];
            }
        }
        self.measure(w.scale)
    }

    fn point(&self, p: usize) -> [f64; 3] {
        let vs = &self.points[p];
        let mut c = [0.0f64; 3];
        for &s in vs {
            for k in 0..3 {
                c[k] += self.scratch[3 * s as usize + k] as f64;
            }
        }
        let n = vs.len() as f64;
        [c[0] / n, c[1] / n, c[2] / n]
    }

    fn measure(&self, scale: f32) -> [f32; COUNT] {
        let mut out = [0.0f32; COUNT];
        let dist = |a: [f64; 3], b: [f64; 3]| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt();
        for (i, d) in self.defs.iter().enumerate() {
            let m = match d {
                Def::Drop(a, b) => self.point(*a)[1] - self.point(*b)[1],
                Def::Path(ps) => ps.windows(2).map(|w| dist(self.point(w[0]), self.point(w[1]))).sum(),
                Def::Ring { edges, u, v } => {
                    let pts: Vec<[f64; 2]> = self.ring_edges[edges.clone()]
                        .iter()
                        .map(|&(a, b, t)| {
                            let (a, b, t) = (3 * a as usize, 3 * b as usize, t as f64);
                            let p = [0, 1, 2].map(|k| {
                                let x = self.scratch[a + k] as f64;
                                x + t * (self.scratch[b + k] as f64 - x)
                            });
                            [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]
                        })
                        .collect();
                    hull_perimeter(pts)
                }
            };
            out[i] = (m * scale as f64) as f32;
        }
        out
    }
}

/// the perimeter of the convex hull of 2D points (Andrew's monotone chain; ties broken by total order, so the same
/// points give the same hull everywhere)
pub fn hull_perimeter(mut p: Vec<[f64; 2]>) -> f64 {
    p.sort_by(|a, b| a[0].total_cmp(&b[0]).then(a[1].total_cmp(&b[1])));
    p.dedup();
    if p.len() < 3 {
        return 0.0;
    }
    let cross = |o: [f64; 2], a: [f64; 2], b: [f64; 2]| (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    let mut h: Vec<[f64; 2]> = Vec::with_capacity(2 * p.len());
    for pass in 0..2 {
        let start = h.len();
        let it: Box<dyn Iterator<Item = &[f64; 2]>> = if pass == 0 { Box::new(p.iter()) } else { Box::new(p.iter().rev()) };
        for &q in it {
            while h.len() >= start + 2 && cross(h[h.len() - 2], h[h.len() - 1], q) <= 0.0 {
                h.pop();
            }
            h.push(q);
        }
        h.pop();
    }
    let mut per = 0.0;
    for i in 0..h.len() {
        let (a, b) = (h[i], h[(i + 1) % h.len()]);
        per += ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
    }
    per
}

#[cfg(test)]
mod tests {
    use super::hull_perimeter;

    #[test]
    fn hull_of_a_square_with_a_dent() {
        let p = vec![[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0], [0.5, 0.2], [0.5, 0.5]];
        assert!((hull_perimeter(p) - 4.0).abs() < 1e-12);
        let circle: Vec<[f64; 2]> = (0..360).map(|k| { let a = (k as f64).to_radians(); [a.cos(), a.sin()] }).collect();
        assert!((hull_perimeter(circle) - std::f64::consts::TAU).abs() < 1e-3);
    }
}
