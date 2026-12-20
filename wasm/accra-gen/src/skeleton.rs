//! Weighted straight skeleton of a polygon with holes (docs/ARCHITECTURE.md §7.5).
//!
//! Wavefront propagation with edge and split events. Every wavefront edge moves inward at its own speed `w`
//! (time is the offset of a unit-speed edge): `w = 0` is a vertical wall that does not move, which turns a hip roof
//! into a gable. Topology changes are handled ring by ring: after an event the affected ring is advanced to the event
//! time, cleaned (coincident vertices merged, zero-width spikes cancelled, rings that collapsed closed) and rebuilt, so
//! simultaneous events in degenerate shapes (rectangles, squares, symmetric plans) need no special cases.
//!
//! The kernel is exact enough for 5 cm-quantised footprints; callers validate the result (`validate`) and fall back
//! to simpler roofs when it fails.

use std::cmp::Ordering;
use std::collections::BinaryHeap;

pub const OUTSIDE: u32 = u32::MAX - 1;
pub const PLATEAU: u32 = u32::MAX - 2;
const EPS: f64 = 1e-7;

#[derive(Clone, Copy, Debug, Default)]
pub struct Node {
    pub p: [f64; 2],
    pub t: f64,
}

/// A skeleton arc between two nodes, separating the faces of two original edges (or OUTSIDE / PLATEAU).
#[derive(Clone, Copy, Debug)]
pub struct Arc {
    pub a: u32,
    pub b: u32,
    pub fa: u32,
    pub fb: u32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Edge {
    pub p0: [f64; 2],
    pub d: [f64; 2],
    pub n: [f64; 2],
    pub c: f64,
    pub w: f64,
    pub n0: u32,
    pub n1: u32,
}

/// Flat top left when the propagation stops at `t_cap`: an outer loop (CCW) with its holes (CW), as node ids.
#[derive(Clone, Debug, Default)]
pub struct Plateau {
    pub outer: Vec<u32>,
    pub holes: Vec<Vec<u32>>,
}

#[derive(Clone, Copy)]
struct Rv {
    p: [f64; 2],
    ein: u32,
    eout: u32,
    node: u32,
}

#[derive(Clone, Copy)]
struct Vtx {
    p: [f64; 2],
    t: f64,
    v: [f64; 2],
    prev: u32,
    next: u32,
    ein: u32,
    eout: u32,
    alive: bool,
    node: u32,
    reflex: bool,
}

#[derive(Clone, Copy)]
struct Ev {
    t: f64,
    kind: u8, // 0 edge (a, b = a.next), 1 split (a = reflex vertex, b = original edge)
    a: u32,
    b: u32,
}
impl PartialEq for Ev {
    fn eq(&self, o: &Self) -> bool {
        self.cmp(o) == Ordering::Equal
    }
}
impl Eq for Ev {}
impl PartialOrd for Ev {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Ev {
    fn cmp(&self, o: &Self) -> Ordering {
        // reversed: BinaryHeap is a max-heap and we want the earliest event, edge events before split events
        o.t.total_cmp(&self.t)
            .then(o.kind.cmp(&self.kind))
            .then(o.a.cmp(&self.a))
            .then(o.b.cmp(&self.b))
    }
}

#[inline]
fn sub(a: [f64; 2], b: [f64; 2]) -> [f64; 2] {
    [a[0] - b[0], a[1] - b[1]]
}
#[inline]
fn dot(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}
#[inline]
fn cross(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[1] - a[1] * b[0]
}
#[inline]
fn dist2(a: [f64; 2], b: [f64; 2]) -> f64 {
    let d = sub(a, b);
    dot(d, d)
}

pub fn signed_area(ring: &[[f64; 2]]) -> f64 {
    let n = ring.len();
    let mut a = 0.0;
    for i in 0..n {
        let j = (i + 1) % n;
        a += ring[i][0] * ring[j][1] - ring[j][0] * ring[i][1];
    }
    a * 0.5
}

#[derive(Default)]
pub struct Skeleton {
    pub nodes: Vec<Node>,
    pub arcs: Vec<Arc>,
    pub edges: Vec<Edge>,
    pub plateaus: Vec<Plateau>,
    pub t_cap: f64,
    pub events: u32,
    pub debug: bool,
    vtx: Vec<Vtx>,
    heap: BinaryHeap<Ev>,
    now: f64,
    /// per original edge: the vertices whose outgoing wavefront edge lies on it (dead ones are dropped lazily)
    frags: Vec<Vec<u32>>,
    // scratch
    ring_a: Vec<Rv>,
    ring_b: Vec<Rv>,
    spare: Vec<Rv>,
}

impl Skeleton {
    pub fn new() -> Self {
        Self::default()
    }

    fn reset(&mut self) {
        self.nodes.clear();
        self.arcs.clear();
        self.edges.clear();
        self.plateaus.clear();
        self.vtx.clear();
        self.heap.clear();
        for f in &mut self.frags {
            f.clear();
        }
        self.events = 0;
        self.now = 0.0;
    }

    /// `rings[0]` is the outer ring (CCW), the others are holes (CW). `weights` has one speed per edge, rings
    /// concatenated; edge `k` of a ring runs from vertex `k` to `k + 1`. Propagation stops at `t_cap` (use
    /// `f64::INFINITY` for a full skeleton). Returns false when the shape defeated the kernel.
    pub fn compute(&mut self, rings: &[Vec<[f64; 2]>], weights: &[f64], t_cap: f64) -> bool {
        self.reset();
        self.t_cap = t_cap;
        let total: usize = rings.iter().map(|r| r.len()).sum();
        if rings.is_empty() || weights.len() != total || rings.iter().any(|r| r.len() < 3) {
            return false;
        }
        // corner nodes and edges
        let mut start_rings: Vec<Vec<Rv>> = Vec::with_capacity(rings.len());
        let mut wi = 0usize;
        for ring in rings {
            let k = ring.len();
            let node0 = self.nodes.len() as u32;
            let edge0 = self.edges.len() as u32;
            for p in ring {
                self.nodes.push(Node { p: *p, t: 0.0 });
            }
            for j in 0..k {
                let p0 = ring[j];
                let p1 = ring[(j + 1) % k];
                let dv = sub(p1, p0);
                let len = dot(dv, dv).sqrt();
                if len < 1e-9 {
                    return false; // duplicate points must be removed by the caller
                }
                let d = [dv[0] / len, dv[1] / len];
                let n = [-d[1], d[0]];
                let w = weights[wi + j];
                if !(w >= 0.0) || !w.is_finite() {
                    return false;
                }
                let e = edge0 + j as u32;
                self.edges.push(Edge { p0, d, n, c: dot(n, p0), w, n0: node0 + j as u32, n1: node0 + ((j + 1) % k) as u32 });
                self.add_arc(node0 + j as u32, node0 + ((j + 1) % k) as u32, e, OUTSIDE);
            }
            wi += k;
            let mut rv = Vec::with_capacity(k);
            for j in 0..k {
                rv.push(Rv {
                    p: ring[j],
                    ein: edge0 + ((j + k - 1) % k) as u32,
                    eout: edge0 + j as u32,
                    node: node0 + j as u32,
                });
            }
            start_rings.push(rv);
        }
        if self.frags.len() < self.edges.len() {
            self.frags.resize_with(self.edges.len(), Vec::new);
        }
        self.rebuild(start_rings, 0.0);
        let limit = 64 + 24 * total as u32 + 4 * total as u32 * total as u32 / 8;
        while let Some(ev) = self.heap.pop() {
            if ev.t > t_cap + 1e-9 {
                break;
            }
            let ok = if ev.kind == 0 {
                let (a, b) = (ev.a as usize, ev.b as usize);
                if !self.vtx[a].alive || !self.vtx[b].alive || self.vtx[a].next != ev.b {
                    continue;
                }
                let t = ev.t.max(self.now);
                self.now = t;
                if cfg!(test) && self.debug { eprintln!("edge event t={:.6} a={} b={} edge={}", t, ev.a, ev.b, self.vtx[a].eout); }
                self.handle_edge(ev.a, t);
                true
            } else {
                if !self.vtx[ev.a as usize].alive {
                    continue;
                }
                let t = ev.t.max(self.now);
                self.now = t;
                let r = self.handle_split(ev.a, ev.b, t);
                if cfg!(test) && self.debug { eprintln!("split event t={:.6} v={} edge={} -> {}", t, ev.a, ev.b, r); }
                r
            };
            if ok {
                self.events += 1;
                if self.events > limit {
                    return false;
                }
            }
        }
        // whatever is still alive at the cap becomes the flat top; with no cap nothing may be left
        let alive = self.vtx.iter().any(|v| v.alive);
        if t_cap.is_finite() {
            self.finish_cap(t_cap);
            true
        } else {
            !alive
        }
    }

    // ----------------------------------------------------------------------------- nodes and arcs
    fn node_at(&mut self, p: [f64; 2], t: f64) -> u32 {
        for (i, n) in self.nodes.iter().enumerate().rev() {
            if (n.t - t).abs() < 1e-6 && dist2(n.p, p) < 2.5e-13 {
                return i as u32;
            }
        }
        self.nodes.push(Node { p, t });
        (self.nodes.len() - 1) as u32
    }

    fn add_arc(&mut self, a: u32, b: u32, fa: u32, fb: u32) {
        if a == b {
            return;
        }
        for ar in &self.arcs {
            let same_nodes = (ar.a == a && ar.b == b) || (ar.a == b && ar.b == a);
            let same_faces = (ar.fa == fa && ar.fb == fb) || (ar.fa == fb && ar.fb == fa);
            if same_nodes && same_faces {
                return;
            }
        }
        self.arcs.push(Arc { a, b, fa, fb });
    }

    // ----------------------------------------------------------------------------- vertex velocity
    fn vel(&self, ein: u32, eout: u32) -> [f64; 2] {
        let ei = &self.edges[ein as usize];
        let ej = &self.edges[eout as usize];
        let det = cross(ei.n, ej.n);
        if det.abs() < 1e-10 {
            // collinear edges: the vertex slides along the common normal
            let w = 0.5 * (ei.w + ej.w);
            return [ei.n[0] * w, ei.n[1] * w];
        }
        [(ei.w * ej.n[1] - ej.w * ei.n[1]) / det, (ei.n[0] * ej.w - ej.n[0] * ei.w) / det]
    }

    // ----------------------------------------------------------------------------- rings
    fn collect_ring(&self, start: u32, t: f64, out: &mut Vec<Rv>) {
        out.clear();
        let mut u = start;
        loop {
            let v = &self.vtx[u as usize];
            let dt = t - v.t;
            out.push(Rv { p: [v.p[0] + v.v[0] * dt, v.p[1] + v.v[1] * dt], ein: v.ein, eout: v.eout, node: v.node });
            u = v.next;
            if u == start {
                break;
            }
        }
    }

    /// Positions at `t` of the vertices from `from` to `to` inclusive (following `next`).
    fn collect_run(&self, from: u32, to: u32, t: f64, out: &mut Vec<Rv>) {
        let mut u = from;
        loop {
            let v = &self.vtx[u as usize];
            let dt = t - v.t;
            out.push(Rv { p: [v.p[0] + v.v[0] * dt, v.p[1] + v.v[1] * dt], ein: v.ein, eout: v.eout, node: v.node });
            if u == to {
                break;
            }
            u = v.next;
        }
    }

    fn kill_ring(&mut self, start: u32) {
        let mut u = start;
        loop {
            self.vtx[u as usize].alive = false;
            u = self.vtx[u as usize].next;
            if u == start {
                break;
            }
        }
    }

    fn rebuild(&mut self, rings: Vec<Vec<Rv>>, t: f64) {
        for mut ring in rings {
            self.clean(&mut ring, t);
            if ring.len() >= 3 {
                self.instantiate(&ring, t);
            } else {
                self.close_small(&ring, t);
            }
        }
    }

    fn instantiate(&mut self, ring: &[Rv], t: f64) {
        let n = ring.len();
        let base = self.vtx.len() as u32;
        for (k, r) in ring.iter().enumerate() {
            let v = self.vel(r.ein, r.eout);
            let reflex = cross(self.edges[r.ein as usize].d, self.edges[r.eout as usize].d) < -1e-9;
            self.vtx.push(Vtx {
                p: r.p,
                t,
                v,
                prev: base + ((k + n - 1) % n) as u32,
                next: base + ((k + 1) % n) as u32,
                ein: r.ein,
                eout: r.eout,
                alive: true,
                node: r.node,
                reflex,
            });
            self.frags[r.eout as usize].push(base + k as u32);
        }
        for k in 0..n as u32 {
            self.push_edge_event(base + k);
        }
        for k in 0..n as u32 {
            if self.vtx[(base + k) as usize].reflex {
                self.push_split_events(base + k);
            }
        }
    }

    fn push_edge_event(&mut self, a: u32) {
        let va = self.vtx[a as usize];
        let b = va.next;
        let vb = self.vtx[b as usize];
        let d = self.edges[va.eout as usize].d;
        let sep = dot(sub(vb.p, va.p), d);
        let rate = dot(sub(vb.v, va.v), d);
        if rate < -1e-12 {
            let tc = va.t + sep.max(0.0) / (-rate);
            if tc <= self.t_cap + 1e-9 {
                self.heap.push(Ev { t: tc, kind: 0, a, b });
            }
        }
    }

    fn push_split_events(&mut self, v: u32) {
        let vv = self.vtx[v as usize];
        for (e, ed) in self.edges.iter().enumerate() {
            let e = e as u32;
            if e == vv.ein || e == vv.eout {
                continue;
            }
            let dist = dot(ed.n, vv.p) - ed.c - ed.w * vv.t;
            let delta = dot(ed.n, vv.v) - ed.w;
            if delta < -1e-12 && dist > -1e-6 {
                let th = vv.t + dist.max(0.0) / (-delta);
                if th <= self.t_cap + 1e-9 {
                    self.heap.push(Ev { t: th, kind: 1, a: v, b: e });
                }
            }
        }
    }

    // ----------------------------------------------------------------------------- events
    fn handle_edge(&mut self, a: u32, t: f64) {
        let mut ring = std::mem::take(&mut self.ring_a);
        self.collect_ring(a, t, &mut ring);
        // the collapsing pair is ring[0] and ring[1]
        let mid = [(ring[0].p[0] + ring[1].p[0]) * 0.5, (ring[0].p[1] + ring[1].p[1]) * 0.5];
        ring[0].p = mid;
        ring[1].p = mid;
        self.kill_ring(a);
        let rings = vec![ring.clone()];
        self.ring_a = ring;
        self.rebuild(rings, t);
    }

    fn handle_split(&mut self, v: u32, e: u32, t: f64) -> bool {
        let vv = self.vtx[v as usize];
        let h = [vv.p[0] + vv.v[0] * (t - vv.t), vv.p[1] + vv.v[1] * (t - vv.t)];
        let ed = self.edges[e as usize];
        // the live fragment of the edge that contains the hit point
        let mut found = None;
        {
            let vtx = &self.vtx;
            let list = &mut self.frags[e as usize];
            list.retain(|&ui| vtx[ui as usize].alive);
            for &ui in list.iter() {
                let u = &vtx[ui as usize];
                let nu = &vtx[u.next as usize];
                let pu = [u.p[0] + u.v[0] * (t - u.t), u.p[1] + u.v[1] * (t - u.t)];
                let pn = [nu.p[0] + nu.v[0] * (t - nu.t), nu.p[1] + nu.v[1] * (t - nu.t)];
                let s0 = dot(sub(h, pu), ed.d);
                let s1 = dot(sub(pn, h), ed.d);
                let off = dot(ed.n, h) - ed.c - ed.w * t;
                if s0 >= -1e-6 && s1 >= -1e-6 && off.abs() < 1e-5 {
                    found = Some(ui);
                    break;
                }
            }
        }
        let Some(a) = found else { return false };
        let b = self.vtx[a as usize].next;
        let (p, nx) = (vv.prev, vv.next);
        if a == v || a == p {
            return false;
        }
        // is the fragment in the same ring as v? walk from v.next until v
        let mut same = false;
        {
            let mut u = nx;
            while u != v {
                if u == a {
                    same = true;
                    break;
                }
                u = self.vtx[u as usize].next;
            }
        }
        let nh = self.node_at(h, t);
        self.add_arc(vv.node, nh, vv.ein, vv.eout);
        let v1 = Rv { p: h, ein: vv.ein, eout: e, node: nh };
        let v2 = Rv { p: h, ein: e, eout: vv.eout, node: nh };
        let mut r1 = std::mem::take(&mut self.ring_a);
        let mut r2 = std::mem::take(&mut self.ring_b);
        r1.clear();
        r2.clear();
        if same {
            // P V N ... A B ... P  ->  [V1 B ... P] and [V2 N ... A]
            r1.push(v1);
            self.collect_run(b, p, t, &mut r1);
            r2.push(v2);
            self.collect_run(nx, a, t, &mut r2);
            self.kill_ring(v);
            let rings = vec![r1.clone(), r2.clone()];
            self.ring_a = r1;
            self.ring_b = r2;
            self.rebuild(rings, t);
        } else {
            // other ring: [V1 B ... A V2 N ... P] as one ring
            r1.push(v1);
            self.collect_run(b, a, t, &mut r1);
            r1.push(v2);
            self.collect_run(nx, p, t, &mut r1);
            self.kill_ring(v);
            self.kill_ring(a);
            let rings = vec![r1.clone()];
            self.ring_a = r1;
            self.ring_b = r2;
            self.rebuild(rings, t);
        }
        true
    }

    // ----------------------------------------------------------------------------- ring cleaning
    /// Merge coincident vertices and cancel zero-width spikes until the ring is a proper polygon (or too small).
    fn clean(&mut self, ring: &mut Vec<Rv>, t: f64) {
        let mut guard = 0;
        'outer: loop {
            guard += 1;
            if guard > 2048 {
                return;
            }
            let n = ring.len();
            if n < 3 {
                return;
            }
            // 1. consecutive vertices at the same place: an edge has collapsed
            for i in 0..n {
                let j = (i + 1) % n;
                if dist2(ring[i].p, ring[j].p) < EPS * EPS {
                    let (a, b) = (ring[i], ring[j]);
                    let mid = [(a.p[0] + b.p[0]) * 0.5, (a.p[1] + b.p[1]) * 0.5];
                    let nd = self.node_at(mid, t);
                    self.add_arc(a.node, nd, a.ein, a.eout);
                    self.add_arc(b.node, nd, b.ein, b.eout);
                    let m = Rv { p: mid, ein: a.ein, eout: b.eout, node: nd };
                    self.replace_run(ring, i, 2, &[m]);
                    continue 'outer;
                }
            }
            // 2. a vertex between two anti-parallel edges: a zero-width spike
            for i in 0..n {
                let ia = (i + n - 1) % n;
                let ib = (i + 1) % n;
                let v = ring[i];
                let d1 = self.edges[v.ein as usize].d;
                let d2 = self.edges[v.eout as usize].d;
                if cross(d1, d2).abs() < 1e-9 && dot(d1, d2) < 0.0 {
                    let (a, b) = (ring[ia], ring[ib]);
                    let la = dist2(a.p, v.p).sqrt();
                    let lb = dist2(b.p, v.p).sqrt();
                    let nv = self.node_at(v.p, t);
                    self.add_arc(v.node, nv, v.ein, v.eout);
                    let lo = la.min(lb);
                    let (dx, dy, l) = if la > 0.0 { (a.p[0] - v.p[0], a.p[1] - v.p[1], la) } else { (b.p[0] - v.p[0], b.p[1] - v.p[1], lb) };
                    let o = if l > 0.0 { [v.p[0] + dx / l * lo, v.p[1] + dy / l * lo] } else { v.p };
                    let no = self.node_at(o, t);
                    self.add_arc(nv, no, v.ein, v.eout);
                    if (la - lb).abs() <= EPS {
                        self.add_arc(a.node, no, a.ein, a.eout);
                        self.add_arc(b.node, no, b.ein, b.eout);
                        let m = Rv { p: o, ein: a.ein, eout: b.eout, node: no };
                        self.replace_run(ring, ia, 3, &[m]);
                    } else if la < lb {
                        self.add_arc(a.node, no, a.ein, a.eout);
                        let a2 = Rv { p: o, ein: a.ein, eout: v.eout, node: no };
                        self.replace_run(ring, ia, 2, &[a2]);
                    } else {
                        self.add_arc(b.node, no, b.ein, b.eout);
                        let b2 = Rv { p: o, ein: v.ein, eout: b.eout, node: no };
                        self.replace_run(ring, i, 2, &[b2]);
                    }
                    continue 'outer;
                }
            }
            // 3. neighbouring edges that are parallel and equally directed but move at different speeds: the lines
            // coincide here and then drift apart, the faster one swallowing the slower fragment (a horizontal arc)
            for i in 0..n {
                let ia = (i + n - 1) % n;
                let ib = (i + 1) % n;
                let v = ring[i];
                let (ei, ej) = (self.edges[v.ein as usize], self.edges[v.eout as usize]);
                if cross(ei.d, ej.d).abs() < 1e-9 && dot(ei.d, ej.d) > 0.0 && (ei.w - ej.w).abs() > 1e-9 {
                    let nv = self.node_at(v.p, t);
                    self.add_arc(v.node, nv, v.ein, v.eout);
                    if ej.w > ei.w {
                        let a = ring[ia];
                        let na = self.node_at(a.p, t);
                        self.add_arc(a.node, na, a.ein, a.eout);
                        self.add_arc(nv, na, v.ein, v.eout);
                        let a2 = Rv { p: a.p, ein: a.ein, eout: v.eout, node: na };
                        self.replace_run(ring, ia, 2, &[a2]);
                    } else {
                        let b = ring[ib];
                        let nb = self.node_at(b.p, t);
                        self.add_arc(b.node, nb, b.ein, b.eout);
                        self.add_arc(nv, nb, v.ein, v.eout);
                        let b2 = Rv { p: b.p, ein: v.ein, eout: b.eout, node: nb };
                        self.replace_run(ring, i, 2, &[b2]);
                    }
                    continue 'outer;
                }
            }
            return;
        }
    }

    /// Replace `count` consecutive vertices starting at `start` (cyclic) with `with`.
    fn replace_run(&mut self, ring: &mut Vec<Rv>, start: usize, count: usize, with: &[Rv]) {
        let n = ring.len();
        let mut out = std::mem::take(&mut self.spare);
        out.clear();
        for k in 0..n - count {
            out.push(ring[(start + count + k) % n]);
        }
        out.extend_from_slice(with);
        std::mem::swap(ring, &mut out);
        self.spare = out;
    }

    /// A ring that collapsed to a segment, a point or nothing.
    fn close_small(&mut self, ring: &[Rv], t: f64) {
        match ring.len() {
            2 => {
                let (a, b) = (ring[0], ring[1]);
                let na = self.node_at(a.p, t);
                let nb = self.node_at(b.p, t);
                self.add_arc(a.node, na, a.ein, a.eout);
                self.add_arc(b.node, nb, b.ein, b.eout);
                self.add_arc(na, nb, a.eout, b.eout);
            }
            1 => {
                let a = ring[0];
                let na = self.node_at(a.p, t);
                self.add_arc(a.node, na, a.ein, a.eout);
            }
            _ => {}
        }
    }

    // ----------------------------------------------------------------------------- the cap
    fn finish_cap(&mut self, t: f64) {
        let mut seen = vec![false; self.vtx.len()];
        let mut loops: Vec<Vec<u32>> = Vec::new();
        for s in 0..self.vtx.len() {
            if !self.vtx[s].alive || seen[s] {
                continue;
            }
            let mut u = s as u32;
            loop {
                seen[u as usize] = true;
                u = self.vtx[u as usize].next;
                if u as usize == s {
                    break;
                }
            }
            let mut ring = Vec::new();
            self.collect_ring(s as u32, t, &mut ring);
            self.clean(&mut ring, t);
            if ring.len() < 3 {
                self.close_small(&ring, t);
                continue;
            }
            let ids: Vec<u32> = ring.iter().map(|r| self.node_at(r.p, t)).collect();
            let n = ring.len();
            for k in 0..n {
                self.add_arc(ring[k].node, ids[k], ring[k].ein, ring[k].eout);
                self.add_arc(ids[k], ids[(k + 1) % n], ring[k].eout, PLATEAU);
            }
            loops.push(ids);
        }
        let area = |ids: &Vec<u32>, nodes: &Vec<Node>| -> f64 {
            let pts: Vec<[f64; 2]> = ids.iter().map(|&i| nodes[i as usize].p).collect();
            signed_area(&pts)
        };
        let mut outers: Vec<(Vec<u32>, f64)> = Vec::new();
        let mut holes: Vec<Vec<u32>> = Vec::new();
        for l in loops {
            let a = area(&l, &self.nodes);
            if a > 0.0 {
                outers.push((l, a));
            } else {
                holes.push(l);
            }
        }
        let mut plateaus: Vec<Plateau> = outers.into_iter().map(|(l, _)| Plateau { outer: l, holes: Vec::new() }).collect();
        for h in holes {
            let q = self.nodes[h[0] as usize].p;
            let mut best: Option<(usize, f64)> = None;
            for (pi, pl) in plateaus.iter().enumerate() {
                let pts: Vec<[f64; 2]> = pl.outer.iter().map(|&i| self.nodes[i as usize].p).collect();
                if point_in_ring(q, &pts) {
                    let a = signed_area(&pts);
                    if best.map_or(true, |(_, ba)| a < ba) {
                        best = Some((pi, a));
                    }
                }
            }
            if let Some((pi, _)) = best {
                plateaus[pi].holes.push(h);
            }
        }
        self.plateaus = plateaus;
    }


    /// Check the skeleton against the input: every face closes, node heights agree with the face planes, and the
    /// projected faces plus the flat tops tile the polygon (`area` = outer area minus holes).
    pub fn validate(&self, area: f64) -> Result<(), &'static str> {
        let mut buf = Vec::new();
        let mut total = 0.0;
        for e in 0..self.edges.len() as u32 {
            let ed = &self.edges[e as usize];
            if ed.n0 == ed.n1 {
                continue;
            }
            if !self.face(e, &mut buf) {
                return Err("face does not close");
            }
            let pts: Vec<[f64; 2]> = buf.iter().map(|&i| self.nodes[i as usize].p).collect();
            for &i in &buf {
                let n = &self.nodes[i as usize];
                // a node on the face satisfies n.p . normal = c + w * t
                let off = dot(ed.n, n.p) - ed.c - ed.w * n.t;
                if off.abs() > 1e-5 * (1.0 + n.t.abs() + ed.w) {
                    return Err("node off the face plane");
                }
            }
            if ed.w > 0.0 {
                let a = signed_area(&pts);
                if a < -1e-6 {
                    return Err("face has negative area");
                }
                total += a;
            }
        }
        for p in &self.plateaus {
            let pts: Vec<[f64; 2]> = p.outer.iter().map(|&i| self.nodes[i as usize].p).collect();
            total += signed_area(&pts);
            for h in &p.holes {
                let pts: Vec<[f64; 2]> = h.iter().map(|&i| self.nodes[i as usize].p).collect();
                total += signed_area(&pts);
            }
        }
        // vertical faces (w = 0) have no projected area, but sloped faces must still tile the polygon
        if (total - area).abs() > 1e-4 * area.max(1.0) {
            return Err("faces do not tile the polygon");
        }
        Ok(())
    }

    // ----------------------------------------------------------------------------- faces
    /// The boundary loop of the face of original edge `e` as node ids, in (s, height) counter-clockwise order starting
    /// at the edge's start corner. False when the face is degenerate (an edge that vanished at t = 0) or ill-formed.
    pub fn face(&self, e: u32, out: &mut Vec<u32>) -> bool {
        out.clear();
        let ed = &self.edges[e as usize];
        if ed.n0 == ed.n1 {
            return false;
        }
        let mine = |a: &Arc| a.fa == e || a.fb == e;
        let base = match self.arcs.iter().position(|a| mine(a) && (a.fa == OUTSIDE || a.fb == OUTSIDE)) {
            Some(i) => i,
            None => return false,
        };
        let n_arcs = self.arcs.iter().filter(|a| mine(a)).count();
        out.push(ed.n0);
        out.push(ed.n1);
        let mut prev = base;
        let mut cur = ed.n1;
        loop {
            let mut next = None;
            for (i, a) in self.arcs.iter().enumerate() {
                if i == prev || !mine(a) {
                    continue;
                }
                if a.a == cur {
                    next = Some((i, a.b));
                    break;
                }
                if a.b == cur {
                    next = Some((i, a.a));
                    break;
                }
            }
            let Some((i, nn)) = next else { return false };
            if nn == ed.n0 {
                return true;
            }
            out.push(nn);
            prev = i;
            cur = nn;
            if out.len() > n_arcs + 2 {
                return false;
            }
        }
    }
}

pub fn point_in_ring(q: [f64; 2], ring: &[[f64; 2]]) -> bool {
    let n = ring.len();
    let mut inside = false;
    let mut j = n - 1;
    for i in 0..n {
        let (a, b) = (ring[i], ring[j]);
        if (a[1] > q[1]) != (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0] {
            inside = !inside;
        }
        j = i;
    }
    inside
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(w: f64, h: f64) -> Vec<[f64; 2]> {
        vec![[-w / 2.0, -h / 2.0], [w / 2.0, -h / 2.0], [w / 2.0, h / 2.0], [-w / 2.0, h / 2.0]]
    }

    fn face_area_sum(sk: &Skeleton) -> f64 {
        // sum of 2-D face areas (projected) over faces with w > 0, plus plateaus
        let mut total = 0.0;
        let mut buf = Vec::new();
        for e in 0..sk.edges.len() as u32 {
            if sk.edges[e as usize].w <= 0.0 {
                continue;
            }
            if sk.face(e, &mut buf) {
                let pts: Vec<[f64; 2]> = buf.iter().map(|&i| sk.nodes[i as usize].p).collect();
                total += signed_area(&pts);
            }
        }
        for p in &sk.plateaus {
            let pts: Vec<[f64; 2]> = p.outer.iter().map(|&i| sk.nodes[i as usize].p).collect();
            total += signed_area(&pts);
            for h in &p.holes {
                let pts: Vec<[f64; 2]> = h.iter().map(|&i| sk.nodes[i as usize].p).collect();
                total += signed_area(&pts); // holes are CW: negative
            }
        }
        total
    }

    #[test]
    fn rectangle_hip() {
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[rect(6.0, 4.0)], &[1.0; 4], f64::INFINITY));
        let interior: Vec<&Node> = sk.nodes.iter().filter(|n| n.t > 0.0).collect();
        assert_eq!(interior.len(), 2, "{:?}", sk.nodes);
        for n in interior {
            assert!((n.t - 2.0).abs() < 1e-9);
            assert!((n.p[0].abs() - 1.0).abs() < 1e-9 && n.p[1].abs() < 1e-9);
        }
        assert!((face_area_sum(&sk) - 24.0).abs() < 1e-9);
    }

    #[test]
    fn square_pyramid() {
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[rect(4.0, 4.0)], &[1.0; 4], f64::INFINITY));
        let interior: Vec<&Node> = sk.nodes.iter().filter(|n| n.t > 0.0).collect();
        assert_eq!(interior.len(), 1);
        assert!((interior[0].t - 2.0).abs() < 1e-9);
        assert!((face_area_sum(&sk) - 16.0).abs() < 1e-9);
    }

    #[test]
    fn rectangle_gable() {
        // short edges (indices 1 and 3) are vertical walls
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[rect(6.0, 4.0)], &[1.0, 0.0, 1.0, 0.0], f64::INFINITY));
        let interior: Vec<&Node> = sk.nodes.iter().filter(|n| n.t > 0.0).collect();
        assert_eq!(interior.len(), 2, "{:?}", sk.nodes);
        for n in interior {
            assert!((n.t - 2.0).abs() < 1e-9);
            assert!((n.p[0].abs() - 3.0).abs() < 1e-9 && n.p[1].abs() < 1e-9, "{:?}", n);
        }
        // the sloped faces cover the whole footprint
        assert!((face_area_sum(&sk) - 24.0).abs() < 1e-9);
        let mut buf = Vec::new();
        assert!(sk.face(1, &mut buf));
        assert!(buf.len() >= 3);
    }

    #[test]
    fn l_shape_covers_area() {
        let l = vec![[0.0, 0.0], [10.0, 0.0], [10.0, 4.0], [4.0, 4.0], [4.0, 10.0], [0.0, 10.0]];
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[l.clone()], &[1.0; 6], f64::INFINITY));
        assert!((face_area_sum(&sk) - signed_area(&l)).abs() < 1e-6, "{}", face_area_sum(&sk));
    }

    #[test]
    fn courtyard_with_cap() {
        let outer = rect(20.0, 20.0);
        let mut hole = rect(6.0, 6.0);
        hole.reverse();
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[outer, hole], &[1.0; 8], 2.0));
        let area = 400.0 - 36.0;
        assert!((face_area_sum(&sk) - area).abs() < 1e-6, "{} vs {}", face_area_sum(&sk), area);
        assert_eq!(sk.plateaus.len(), 1);
        assert_eq!(sk.plateaus[0].holes.len(), 1);
    }

    #[test]
    fn capped_hip_has_flat_top() {
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[rect(20.0, 12.0)], &[1.0; 4], 2.0));
        assert_eq!(sk.plateaus.len(), 1);
        assert!((face_area_sum(&sk) - 240.0).abs() < 1e-6);
    }

    #[test]
    fn triangle() {
        let tri = vec![[0.0, 0.0], [6.0, 0.0], [2.0, 5.0]];
        let mut sk = Skeleton::new();
        assert!(sk.compute(&[tri.clone()], &[1.0; 3], f64::INFINITY));
        assert!((face_area_sum(&sk) - signed_area(&tri)).abs() < 1e-9);
    }

    // ------------------------------------------------------------------ fuzz
    struct Rng(u64);
    impl Rng {
        fn next(&mut self) -> f64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            (self.0 >> 11) as f64 / (1u64 << 53) as f64
        }
    }

    fn skyline(rng: &mut Rng, cols: usize, integer: bool) -> Vec<[f64; 2]> {
        let mut hs = Vec::new();
        let mut ws = Vec::new();
        let mut last = -1.0;
        for _ in 0..cols {
            let mut h = 2.0 + rng.next() * 8.0;
            let mut w = 2.0 + rng.next() * 6.0;
            if integer {
                h = h.round();
                w = w.round();
            }
            if (h - last).abs() < 1e-9 {
                *ws.last_mut().unwrap() += w;
            } else {
                hs.push(h);
                ws.push(w);
                last = h;
            }
        }
        let mut pts = vec![[0.0, 0.0]];
        let mut x = 0.0;
        for k in 0..hs.len() {
            x += ws[k];
            pts.push([x - ws[k], hs[k]]);
            pts.push([x, hs[k]]);
        }
        pts.push([x, 0.0]);
        // pts so far: (0,0), then for each column its top-left and top-right; close along the bottom
        let mut ring: Vec<[f64; 2]> = Vec::new();
        ring.push([0.0, 0.0]);
        ring.push([x, 0.0]);
        for k in (0..hs.len()).rev() {
            let xr = ws[..=k].iter().sum::<f64>();
            let xl = xr - ws[k];
            ring.push([xr, hs[k]]);
            ring.push([xl, hs[k]]);
        }
        // remove consecutive duplicates / collinear points
        let mut out: Vec<[f64; 2]> = Vec::new();
        for p in ring {
            if out.last().map_or(true, |q| dist2(*q, p) > 1e-12) {
                out.push(p);
            }
        }
        if out.len() > 1 && dist2(out[0], *out.last().unwrap()) < 1e-12 {
            out.pop();
        }
        let n = out.len();
        let mut keep = Vec::new();
        for i in 0..n {
            let (a, b, c) = (out[(i + n - 1) % n], out[i], out[(i + 1) % n]);
            if cross(sub(b, a), sub(c, b)).abs() > 1e-9 {
                keep.push(b);
            }
        }
        if signed_area(&keep) < 0.0 {
            keep.reverse();
        }
        let _ = pts;
        keep
    }

    fn star(rng: &mut Rng, n: usize) -> Vec<[f64; 2]> {
        let mut ring = Vec::new();
        for k in 0..n {
            let a = (k as f64 + 0.15 + 0.7 * rng.next()) / n as f64 * std::f64::consts::TAU;
            let r = 3.0 + rng.next() * 7.0;
            ring.push([r * a.cos(), r * a.sin()]);
        }
        ring
    }

    fn run(ring: Vec<[f64; 2]>, weights: Vec<f64>, cap: f64) -> Result<(), String> {
        let area = signed_area(&ring);
        let mut sk = Skeleton::new();
        if !sk.compute(&[ring], &weights, cap) {
            return Err("compute failed".into());
        }
        sk.validate(area).map_err(|e| e.to_string())
    }

    #[test]
    fn fuzz_skyline_and_star() {
        let mut rng = Rng(0x9E3779B97F4A7C15);
        let mut fails = Vec::new();
        let mut total = 0;
        for case in 0..4000 {
            let k = (rng.next() * 6.0) as usize;
            let ring = if case % 3 == 0 { skyline(&mut rng, 2 + k, true) }
                       else if case % 3 == 1 { skyline(&mut rng, 2 + k, false) }
                       else { star(&mut rng, 5 + k + (k >> 1)) };
            if ring.len() < 3 { continue; }
            total += 1;
            let n = ring.len();
            let mode = case % 4;
            let weights: Vec<f64> = (0..n).map(|k| match mode { 0 => 1.0, 1 => if k % 3 == 0 { 0.0 } else { 1.0 }, 2 => 0.5 + (k % 3) as f64, _ => 1.0 }).collect();
            let cap = if mode == 3 { 1.0 + rng.next() * 2.0 } else { f64::INFINITY };
            // weights with adjacent zeros make stationary corners; skip those
            if weights.windows(2).any(|w| w[0] == 0.0 && w[1] == 0.0) || (weights[0] == 0.0 && weights[n - 1] == 0.0) { continue; }
            if let Err(e) = run(ring.clone(), weights, cap) {
                fails.push((case, mode, format!("{} cap={:?}", e, cap), ring));
            }
        }
        let mut per_mode = [0usize; 4];
        for f in &fails { per_mode[f.1 as usize] += 1; }
        eprintln!("failures per mode (0 uniform, 1 zero-speed edges, 2 mixed speeds, 3 uniform+cap): {:?}", per_mode);
        let mut smallest = fails.iter().collect::<Vec<_>>();
        smallest.sort_by_key(|f| f.3.len());
        for f in smallest.iter().take(4) {
            let n = f.3.len();
            let w: Vec<f64> = (0..n).map(|k| match f.1 { 0 => 1.0, 1 => if k % 3 == 0 { 0.0 } else { 1.0 }, 2 => 0.5 + (k % 3) as f64, _ => 1.0 }).collect();
            eprintln!("case {} mode {} n={}: {} ring {:?} weights {:?}", f.0, f.1, n, f.2, f.3, w);
        }
        eprintln!("fuzz: {} failures of {}", fails.len(), total);
        assert!(fails.len() * 100 < total, "too many failures: {} of {}", fails.len(), total);
    }

    #[test]
    fn debug_weighted_rectangles() {
        for w in [[1.0, 2.0, 1.0, 2.0], [1.0, 0.5, 1.0, 0.5], [1.0, 1.0, 2.0, 1.0], [1.0, 0.0, 2.0, 0.0], [0.5, 1.5, 2.5, 0.5]] {
            let mut sk = Skeleton::new();
            let ok = sk.compute(&[rect(6.0, 4.0)], &w, f64::INFINITY);
            eprintln!("w={:?} ok={} validate={:?}", w, ok, sk.validate(24.0));
            for n in &sk.nodes { if n.t > 0.0 { eprintln!("   node {:?}", n); } }
        }
    }

    #[test]
    fn debug_l_weighted() {
        let ring = vec![[0.0, 0.0], [10.0, 0.0], [10.0, 7.0], [3.0, 7.0], [3.0, 4.0], [0.0, 4.0]];
        let w = [0.5, 1.5, 2.5, 0.5, 1.5, 2.5];
        let mut sk = Skeleton::new();
        sk.debug = true;
        let ok = sk.compute(&[ring.clone()], &w, f64::INFINITY);
        eprintln!("ok={} validate={:?}", ok, sk.validate(signed_area(&ring)));
        for (i, n) in sk.nodes.iter().enumerate() { eprintln!("   node {} {:?}", i, n); }
        for a in &sk.arcs { eprintln!("   arc {:?}", a); }
        for (i, v) in sk.vtx.iter().enumerate() { eprintln!("   vtx {} p={:?} t={:.4} v={:?} ein={} eout={} reflex={}", i, v.p, v.t, v.v, v.ein, v.eout, v.reflex); }
    }

    #[test]
    fn debug_case_223() {
        let ring = vec![[0.0, 0.0], [11.681768631381079, 0.0], [11.681768631381079, 8.764542885909512], [4.118733651815277, 8.764542885909512], [4.118733651815277, 9.10166209513889], [0.0, 9.10166209513889]];
        let area = signed_area(&ring);
        let mut bad = Vec::new();
        for k in 0..400 {
            let cap = 0.5 + k as f64 * 0.0125;
            let mut sk = Skeleton::new();
            let ok = sk.compute(&[ring.clone()], &[1.0; 6], cap);
            let v = sk.validate(area);
            if !ok || v.is_err() { bad.push((cap, ok, v)); }
        }
        eprintln!("bad caps: {} {:?}", bad.len(), bad.iter().take(5).collect::<Vec<_>>());
        if let Some((cap, _, _)) = bad.first() {
            let mut sk = Skeleton::new();
            sk.debug = true;
            sk.compute(&[ring.clone()], &[1.0; 6], *cap);
            eprintln!("cap {} validate {:?}", cap, sk.validate(area));
            for (i, n) in sk.nodes.iter().enumerate() { eprintln!("   node {} {:?}", i, n); }
            for a in &sk.arcs { eprintln!("   arc {:?}", a); }
            for pl in &sk.plateaus { eprintln!("   plateau {:?}", pl); }
        }
    }
}
