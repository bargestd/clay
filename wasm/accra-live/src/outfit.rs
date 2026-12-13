//! live.ts LiveOutfit: an outfit's live cloth, its garments (None: one left as fitted), the body they meet, each over
//! the ones under it (the layers its constructor sets up: samplesOf, `highest`, the room, the ceilings), and the
//! frame's calls (setBody, setGuides, reset, tune, step, asleepOf), in the TypeScript's order.
use crate::body::Body;
use crate::cells::{Cells, FxSet};
use crate::garment::{Air, Garment, Spec, QUIET};
use crate::jsmath::{max, min, truthy};

const OVER: f64 = crate::garment::live::OVER;
const GAP: f64 = crate::garment::live::GAP;
const SAME_POSE: f64 = crate::garment::live::SAME_POSE;

/** a garment's triangles at rest as places on its cloth (live.ts samplesOf) */
struct Samples {
    p: Vec<f64>,
    d: Vec<f64>,
    nrm: Vec<f64>,
    of: Vec<i32>,
}

fn samples_of(g: &Garment, body: &Body) -> Samples {
    let (t_, x, dd, bp, bn, n) = (&g.tri, &g.x, &g.rest_d, &body.pos, &body.nrm, g.n as u64);
    let mut s = Samples { p: Vec::new(), d: Vec::new(), nrm: Vec::new(), of: Vec::new() };
    let at = |s: &mut Samples, x: f64, y: f64, z: f64, a: i32, b: i32, c: i32| {
        let mut k = body.search(x, y, z, 2);
        if k < 0 {
            return;
        }
        k = body.walk(x, y, z, k);
        let k = k as usize;
        s.p.extend_from_slice(&[x, y, z]);
        s.nrm.extend_from_slice(&[bn[3 * k] as f64, bn[3 * k + 1] as f64, bn[3 * k + 2] as f64]);
        s.of.extend_from_slice(&[a, b, c]);
        s.d.push((x - bp[3 * k] as f64) * bn[3 * k] as f64 + (y - bp[3 * k + 1] as f64) * bn[3 * k + 1] as f64 + (z - bp[3 * k + 2] as f64) * bn[3 * k + 2] as f64);
    };
    let mut edges: FxSet<u64> = FxSet::default();
    let mut t = 0;
    while t + 2 < t_.len() {
        let (a, b, c) = (t_[t] as usize, t_[t + 1] as usize, t_[t + 2] as usize);
        t += 3;
        if !dd[a].is_finite() || !dd[b].is_finite() || !dd[c].is_finite() {
            continue;
        }
        at(
            &mut s,
            (x[3 * a] + x[3 * b] + x[3 * c]) / 3.0,
            (x[3 * a + 1] + x[3 * b + 1] + x[3 * c + 1]) / 3.0,
            (x[3 * a + 2] + x[3 * b + 2] + x[3 * c + 2]) / 3.0,
            a as i32,
            b as i32,
            c as i32,
        );
        for (u, v) in [(a, b), (b, c), (c, a)] {
            let key = if u < v { u as u64 * n + v as u64 } else { v as u64 * n + u as u64 };
            if !edges.insert(key) {
                continue;
            }
            at(&mut s, (x[3 * u] + x[3 * v]) / 2.0, (x[3 * u + 1] + x[3 * v + 1]) / 2.0, (x[3 * u + 2] + x[3 * v + 2]) / 2.0, u as i32, v as i32, -1);
        }
    }
    s
}

pub struct Outfit {
    pub body: Body,
    pub garments: Vec<Option<Garment>>,
}

impl Outfit {
    pub fn new(body: Body) -> Outfit {
        Outfit { body, garments: Vec::new() }
    }
    pub fn add(&mut self, s: Option<&Spec>) {
        let g = s.map(|s| Garment::new(s, &self.body));
        self.garments.push(g);
    }

    /// the layers: where another garment lies under a point (nearer the skin there, as fitted), the point keeps clear
    /// of it as well as of the skin (the rest of LiveOutfit's constructor)
    pub fn layers(&mut self) {
        let gs: Vec<usize> = (0..self.garments.len()).filter(|&i| self.garments[i].is_some()).collect();
        // (samplesOf is read only by the pairs below: none made with fewer than two garments, the same answers)
        if gs.len() < 2 {
            return;
        }
        let samples: Vec<Samples> = gs.iter().map(|&i| samples_of(self.garments[i].as_ref().unwrap(), &self.body)).collect();
        let r2 = OVER * OVER;
        for (ia, &ga) in gs.iter().enumerate() {
            for &gb in gs.iter() {
                if ga == gb {
                    continue;
                }
                // (a and b two garments of the one Vec: a's clearances and b's ceilings change)
                let (a, b) = if ga < gb {
                    let (l, r) = self.garments.split_at_mut(gb);
                    (l[ga].as_mut().unwrap(), r[0].as_mut().unwrap())
                } else {
                    let (l, r) = self.garments.split_at_mut(ga);
                    (r[0].as_mut().unwrap(), l[gb].as_mut().unwrap())
                };
                let mut under = Cells::new(OVER);
                let mut lo = [f64::INFINITY; 3];
                let mut hi = [f64::NEG_INFINITY; 3];
                for u in 0..b.n {
                    if !b.rest_d[u].is_finite() {
                        continue;
                    }
                    under.add(u as u32, b.x[3 * u], b.x[3 * u + 1], b.x[3 * u + 2]);
                    for j in 0..3 {
                        lo[j] = min(lo[j], b.x[3 * u + j] - OVER);
                        hi[j] = max(hi[j], b.x[3 * u + j] + OVER);
                    }
                }
                let (brd, bx) = (&b.rest_d, &b.x);
                let highest = |px: f64, py: f64, pz: f64, nx: f64, ny: f64, nz: f64, top: f64| -> f64 {
                    let mut most = f64::NEG_INFINITY;
                    let steps = if top.is_finite() && top > 0.0 { (top / OVER).floor() } else { 0.0 };
                    let far = steps * OVER;
                    let (fx, fy, fz) = (px - nx * far, py - ny * far, pz - nz * far);
                    if max(px, fx) < lo[0] || min(px, fx) > hi[0] || max(py, fy) < lo[1] || min(py, fy) > hi[1] || max(pz, fz) < lo[2] || min(pz, fz) > hi[2] {
                        return most;
                    }
                    let mut s = 0.0f64;
                    while s <= steps {
                        let (qx, qy, qz) = (px - nx * s * OVER, py - ny * s * OVER, pz - nz * s * OVER);
                        under.near(qx, qy, qz, 1, |u| {
                            let u = u as usize;
                            if !(brd[u] < top) || brd[u] <= most {
                                return;
                            }
                            let (dx, dy, dz) = (bx[3 * u] - qx, bx[3 * u + 1] - qy, bx[3 * u + 2] - qz);
                            if dx * dx + dy * dy + dz * dz <= r2 {
                                most = brd[u];
                            }
                        });
                        s += 1.0;
                    }
                    most
                };
                let mut room = vec![f64::INFINITY; a.n];
                for v in 0..a.n {
                    if !truthy(a.w[v]) {
                        continue;
                    }
                    let most = highest(a.x[3 * v], a.x[3 * v + 1], a.x[3 * v + 2], a.rest_n[3 * v], a.rest_n[3 * v + 1], a.rest_n[3 * v + 2], a.rest_d[v] - 0.001);
                    if most > f64::NEG_INFINITY {
                        room[v] = a.rest_d[v] - most - GAP;
                    }
                }
                let sa = &samples[ia];
                for k in 0..sa.d.len() {
                    let o = 3 * k;
                    let most = highest(sa.p[o], sa.p[o + 1], sa.p[o + 2], sa.nrm[o], sa.nrm[o + 1], sa.nrm[o + 2], sa.d[k] - 0.001);
                    if most == f64::NEG_INFINITY {
                        continue;
                    }
                    let r = sa.d[k] - most - GAP;
                    for j in 0..3 {
                        let v = sa.of[o + j];
                        if v >= 0 && r < room[v as usize] {
                            room[v as usize] = r;
                        }
                    }
                }
                for v in 0..a.n {
                    if truthy(a.w[v]) && room[v] < f64::INFINITY {
                        a.clear[v] = max(a.clear[v], a.rest_d[v] - max(0.0, room[v]));
                    }
                }
                // (and what lies under it no farther out than fitted: under its points or its triangles)
                let mut over = Cells::new(OVER);
                for v in 0..a.n {
                    if a.rest_d[v].is_finite() {
                        over.add(v as u32, a.x[3 * v], a.x[3 * v + 1], a.x[3 * v + 2]);
                    }
                }
                for k in 0..sa.d.len() {
                    over.add((a.n + k) as u32, sa.p[3 * k], sa.p[3 * k + 1], sa.p[3 * k + 2]);
                }
                for u in 0..b.n {
                    if !truthy(b.w[u]) || !b.rest_d[u].is_finite() {
                        continue;
                    }
                    let (px, py, pz) = (b.x[3 * u], b.x[3 * u + 1], b.x[3 * u + 2]);
                    let low = b.rest_d[u] + 0.001;
                    let mut covered = false;
                    let an = a.n;
                    over.near(px, py, pz, 1, |v| {
                        if covered {
                            return;
                        }
                        let v = v as usize;
                        let (xx, i, dv) = if v < an { (&a.x, v, a.rest_d[v]) } else { (&sa.p, v - an, sa.d[v - an]) };
                        let (dx, dy, dz) = (xx[3 * i] - px, xx[3 * i + 1] - py, xx[3 * i + 2] - pz);
                        if dv > low && dx * dx + dy * dy + dz * dz <= r2 {
                            covered = true;
                        }
                    });
                    if covered {
                        b.ceil[u] = min(b.ceil[u], max(b.rest_d[u], b.clear[u]));
                    }
                }
            }
        }
    }

    /// the body posed (its topology the same)
    pub fn set_body(&mut self, pos: &[f32], nrm: &[f32]) {
        // (mostMove: a NaN difference is never the most)
        let was = &self.body.pos;
        let same = was.len() == pos.len() && {
            let mut most = 0.0f64;
            for i in 0..pos.len() {
                let d = (was[i] as f64 - pos[i] as f64).abs();
                if d > most {
                    most = d;
                }
            }
            most <= SAME_POSE
        };
        self.body.update(pos, nrm);
        if !same {
            for g in self.garments.iter_mut().flatten() {
                g.quiet = 0;
                g.calm = 0.0;
            }
        }
    }

    pub fn reset(&mut self) {
        for g in self.garments.iter_mut().flatten() {
            g.reset();
        }
        self.body.arrived();
    }

    /// a frame; `only`: the garments stepped (None: all)
    pub fn step(&mut self, dt: f64, air: &Air, only: Option<&[u32]>, t0: f64, t1: f64) {
        let body = &self.body;
        match only {
            Some(o) => {
                for &i in o {
                    if let Some(Some(g)) = self.garments.get_mut(i as usize) {
                        g.step(dt, air, body, t0, t1);
                    }
                }
            }
            None => {
                for g in self.garments.iter_mut().flatten() {
                    g.step(dt, air, body, t0, t1);
                }
            }
        }
        if t1 >= 1.0 {
            self.body.arrived();
        }
    }

    pub fn asleep_of(&self, only: Option<&[u32]>) -> bool {
        let quiet = |i: usize| match self.garments.get(i) {
            Some(Some(g)) => g.quiet > QUIET,
            _ => true,
        };
        match only {
            Some(o) => o.iter().all(|&i| quiet(i as usize)),
            None => (0..self.garments.len()).all(quiet),
        }
    }
}
