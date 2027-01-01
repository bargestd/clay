//! A project's own roads (docs/worklog/city-systems-session.md, Cars): what is drawn on a floor, a click a point, made into roads. `line`
//! rounds it, `net` finds where roads meet, `junction` lays what is between them. The traffic (wasm/accra-sim own.rs) takes the first two
//! compiled in, and the surface (src/roads/own, in a worker of its own) all three, so that cars drive on what is seen.
//!
//! Cost: once a change, never a frame. Pieces are sorted by where they begin, so it grows with the roads and what lies beside them, not
//! with their square.

pub mod junction;
pub mod line;
pub mod net;

#[cfg(feature = "web")]
mod web {
    use crate::{junction, line::Frame, net::Road};
    use wasm_bindgen::prelude::*;

    /// numbers a road has before its points: lanes along it and back, class, half width, corners' radius, its sides' widths (left, right),
    /// how many points
    const HEAD: usize = 8;
    pub fn read(d: &[f64]) -> Vec<Road> {
        let (mut out, mut o) = (Vec::new(), 0);
        while o + HEAD <= d.len() {
            let n = d[o + 7].max(0.0) as usize;
            let Some(p) = d.get(o + HEAD..o + HEAD + 2 * n) else { break };
            out.push(Road { lf: d[o], lb: d[o + 1], cls: d[o + 2], hw: d[o + 3].max(1.0), corner: d[o + 4], side: [d[o + 5], d[o + 6]], pts: p.chunks_exact(2).map(|q| [q[0], q[1]]).collect() });
            o += HEAD + 2 * n;
        }
        out
    }
    fn put(out: &mut Vec<f64>, f: &[Frame]) {
        out.push(f.len() as f64);
        for q in f { out.extend([q.p[0], q.p[1], q.t[0], q.t[1], q.s]); }
    }
    /// one road's points (x, y each) as it runs, rounded: what the editor draws, picks and frames
    #[wasm_bindgen]
    pub fn line(pts: &[f64]) -> Vec<f64> {
        crate::line::smooth(&pts.chunks_exact(2).map(|q| [q[0], q[1]]).collect::<Vec<_>>()).into_iter().flatten().collect()
    }
    /// The roads `d` (HEAD numbers each, then its points: m east and north) laid out, as one list: how many pieces, corners, surfaces and
    /// stop lines, then each in turn.
    /// A piece: road, where it starts along it, what its two ends lose of their surface, of their lines, whether each is a dead end, its line.
    /// A corner: road and side it comes from, road and side it goes to, its line. (A line: how many places, then each: x, y, its way, how far.)
    /// A surface: road, how many points, how many numbers in its triangles, the points, the triangles.
    /// A stop line: road, x, y, the way out of the junction, from and to (m right of it).
    #[wasm_bindgen]
    pub fn plan(d: &[f64]) -> Vec<f64> {
        let p = junction::plan(&read(d));
        let mut out = vec![p.runs.len() as f64, p.corners.len() as f64, p.pads.len() as f64, p.stops.len() as f64];
        for r in &p.runs {
            out.extend([r.road as f64, r.s0, r.trim[0], r.trim[1], r.paint[0], r.paint[1], r.dead[0] as u8 as f64, r.dead[1] as u8 as f64]);
            put(&mut out, &r.f);
        }
        for c in &p.corners { out.extend([c.from.0 as f64, c.from.1 as f64, c.to.0 as f64, c.to.1 as f64]); put(&mut out, &c.f); }
        for q in &p.pads {
            out.extend([q.road as f64, q.v.len() as f64, q.i.len() as f64]);
            out.extend(q.v.iter().flatten());
            out.extend(q.i.iter().map(|&i| i as f64));
        }
        for s in &p.stops { out.extend([s.road as f64, s.f.p[0], s.f.p[1], s.f.t[0], s.f.t[1], s.from, s.to]); }
        out
    }
}

#[cfg(test)]
mod tests {
    use crate::{junction::*, line::*, net::*};
    fn road(p: &[P]) -> Road { Road { pts: p.to_vec(), hw: 3.0, lf: 1.0, lb: 1.0, cls: 10.0, corner: 5.0, side: [0.15, 2.0] } }
    /// every surface covers what its ring does, once, and its corners start and end where the roads' edges stop
    fn whole(roads: &[Road]) -> Plan {
        let p = plan(roads);
        for q in &p.pads {
            let n = q.v.len() - q.i.iter().step_by(3).all(|&k| k as usize == q.v.len() - 1) as usize;
            let ring: f64 = (0..n).map(|k| { let (a, b) = (q.v[k], q.v[(k + 1) % n]); 0.5 * (a[0] * b[1] - a[1] * b[0]) }).sum::<f64>().abs();
            let tris: f64 = q.i.chunks_exact(3).map(|t| { let (a, b, c) = (q.v[t[0] as usize], q.v[t[1] as usize], q.v[t[2] as usize]); 0.5 * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])).abs() }).sum();
            assert!((ring - tris).abs() < 1e-3 * ring, "ring {ring} triangles {tris}");
        }
        let mut edges: Vec<P> = Vec::new();
        for r in &p.runs {
            let h = roads[r.road].hw;
            for s in [r.trim[0], r.f[r.f.len() - 1].s - r.trim[1]] {
                let f = frame_at(&r.f, s);
                for k in [-h, h] { edges.push([f.p[0] + f.t[1] * k, f.p[1] - f.t[0] * k]); }
            }
        }
        for c in &p.corners { for q in [c.f[0].p, c.f[c.f.len() - 1].p] { assert!(edges.iter().any(|&e| dist(e, q) < 1e-6), "a corner hangs at {q:?}"); } }
        p
    }
    #[test] fn a_line_goes_through_its_points_and_straight_stays_straight() {
        assert_eq!(smooth(&[[0.0, 0.0], [300.0, 0.0]]).len(), 2);
        let p = [[0.0, 0.0], [40.0, 0.0], [40.0, 40.0], [90.0, 60.0]];
        let l = smooth(&p);
        for q in p { assert!(l.iter().any(|&a| dist(a, q) < 1e-6)); }
        assert!(l.len() > 10 && l.len() < 90, "{}", l.len());
    }
    #[test] fn a_crossing_is_one_junction_of_four() {
        let p = whole(&[road(&[[-50.0, 0.0], [50.0, 0.0]]), road(&[[0.0, -50.0], [0.0, 50.0]])]);
        assert_eq!((p.runs.len(), p.corners.len(), p.pads.len(), p.stops.len()), (4, 4, 1, 2));
        // (half the other's width and the arc)
        for r in &p.runs { assert!((r.trim[0] + r.trim[1] - 8.0).abs() < 1e-6, "{:?}", r.trim); }
        // the corners are arcs of the radius asked for, and the block is on their right
        for c in &p.corners { let m = c.f[c.f.len() / 2]; let o = [8.0 * m.p[0].signum(), 8.0 * m.p[1].signum()]; assert!((dist(m.p, o) - 5.0).abs() < 0.01); assert!(m.t[1] * (o[0] - m.p[0]) - m.t[0] * (o[1] - m.p[1]) > 0.0); }
    }
    #[test] fn an_end_put_on_a_road_joins_it() {
        for y in [0.0, 2.0, -2.0] {
            let p = whole(&[road(&[[-50.0, 0.0], [50.0, 0.0]]), road(&[[10.0, y], [10.0, 50.0]])]);
            assert_eq!((p.runs.len(), p.corners.len(), p.pads.len(), p.stops.len()), (3, 3, 1, 1), "{y}");
            assert_eq!(p.stops[0].road, 1);
        }
        // (too far off: two roads)
        assert_eq!(whole(&[road(&[[-50.0, 0.0], [50.0, 0.0]]), road(&[[10.0, 6.0], [10.0, 50.0]])]).pads.len(), 0);
    }
    #[test] fn an_end_on_an_end_goes_on() {
        let p = whole(&[road(&[[-50.0, 0.0], [0.0, 0.0]]), road(&[[0.0, 0.3], [50.0, 0.3]])]);
        assert_eq!((p.runs.len(), p.pads.len()), (2, 0));
        let p = whole(&[road(&[[-50.0, 0.0], [0.0, 0.0]]), road(&[[0.0, 0.0], [0.0, 50.0]])]);
        assert_eq!((p.runs.len(), p.corners.len(), p.pads.len(), p.stops.len()), (2, 2, 1, 0));
        // (and into a wider one)
        let mut w = road(&[[0.0, 0.0], [50.0, 0.0]]); w.hw = 6.0;
        assert_eq!(whole(&[road(&[[-50.0, 0.0], [0.0, 0.0]]), w]).pads.len(), 1);
    }
    #[test] fn a_road_may_cross_itself_and_come_round() {
        let p = whole(&[road(&[[-60.0, 0.0], [40.0, 0.0], [40.0, 40.0], [0.0, 40.0], [0.0, -60.0]])]);
        assert_eq!(p.pads.len(), 1); assert_eq!(p.corners.len(), 4);
        let p = whole(&[road(&[[0.0, 0.0], [60.0, 0.0], [60.0, 60.0], [0.0, 60.0], [0.0, 0.0]])]);
        assert_eq!((p.pads.len(), p.runs.len()), (0, 2)); assert!(p.runs.iter().all(|r| !r.dead[0] && !r.dead[1]));
    }
    #[test] fn odd_meetings_stay_whole() {
        // sharp, short, close together, five at once, uneven
        for a in [20.0f64, 35.0, 60.0, 120.0, 160.0] {
            let d = a.to_radians();
            whole(&[road(&[[-60.0, 0.0], [60.0, 0.0]]), road(&[[0.0, 0.0], [60.0 * d.cos(), 60.0 * d.sin()]])]);
        }
        whole(&[road(&[[-60.0, 0.0], [60.0, 0.0]]), road(&[[0.0, 0.0], [0.0, 60.0]]), road(&[[9.0, 0.0], [9.0, -60.0]])]);
        let star: Vec<Road> = (0..5).map(|k| { let a = k as f64 * 1.2566; road(&[[0.0, 0.0], [60.0 * a.cos(), 60.0 * a.sin()]]) }).collect();
        let p = whole(&star);
        assert_eq!((p.pads.len(), p.corners.len()), (1, 5));
        whole(&[road(&[[0.0, 0.0], [0.2, 0.0]]), road(&[]), road(&[[5.0, 5.0]])]);
    }
}
