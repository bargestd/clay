//! A road's line: the points somebody put, rounded into a curve through them (a centripetal Catmull-Rom, which the city's drawn roads
//! have as well: it goes through every point and never loops), as few points as keep to it, and what is read off it.

pub type P = [f64; 2];

pub fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1]] }
pub fn len(a: P) -> f64 { a[0].hypot(a[1]) }
pub fn dist(a: P, b: P) -> f64 { len(sub(a, b)) }
pub fn mix(a: P, b: P, t: f64) -> P { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }

/// two points nearer than this are one
const SAME: f64 = 0.5;
/// how far the line may leave the curve (m), how much it may turn at a point (cosine), how long a piece of a curve may be (m)
const OFF: f64 = 0.02;
const TURN: f64 = 0.9962; // 5 degrees
const LONG: f64 = 24.0;

/// the curve through `p`, as points. An end that comes back to the start (within `SAME`) goes round without a corner
pub fn smooth(p: &[P]) -> Vec<P> {
    let mut c: Vec<P> = Vec::with_capacity(p.len());
    for &q in p {
        if c.last().is_none_or(|&l| dist(l, q) >= SAME) { c.push(q); }
    }
    // (the last point stays where it was put)
    if let (Some(&z), true) = (p.last(), c.len() > 1) { let n = c.len(); c[n - 1] = z; }
    if c.len() < 3 { return c; }
    let n = c.len();
    let round = n > 3 && dist(c[0], c[n - 1]) < SAME;
    if round { c[n - 1] = c[0]; }
    let mut out = vec![c[0]];
    for i in 0..n - 1 {
        let (b, d) = (c[i], c[i + 1]);
        let a = if i > 0 { c[i - 1] } else if round { c[n - 2] } else { [2.0 * b[0] - d[0], 2.0 * b[1] - d[1]] };
        let e = if i + 2 < n { c[i + 2] } else if round { c[1] } else { [2.0 * d[0] - b[0], 2.0 * d[1] - b[1]] };
        let (t1, t2, t3) = { let k = |u: P, v: P| dist(u, v).sqrt().max(1e-4); let t1 = k(a, b); let t2 = t1 + k(b, d); (t1, t2, t2 + k(d, e)) };
        let at = |u: f64| -> P {
            let t = t1 + (t2 - t1) * u;
            let l = |p: P, q: P, x: f64, y: f64| mix(p, q, (t - x) / (y - x));
            let (q1, q2, q3) = (l(a, b, 0.0, t1), l(b, d, t1, t2), l(d, e, t2, t3));
            l(l(q1, q2, 0.0, t2), l(q2, q3, t1, t3), t1, t2)
        };
        // (straight as it is when the curve is: one piece of any length)
        part(&at, 0.0, b, 1.0, d, 0, &mut out);
    }
    out
}
fn part(at: &impl Fn(f64) -> P, u: f64, a: P, v: f64, b: P, deep: u32, out: &mut Vec<P>) {
    let m = at(0.5 * (u + v));
    let (x, y) = (sub(m, a), sub(b, m));
    let (lx, ly) = (len(x).max(1e-9), len(y).max(1e-9));
    let cos = (x[0] * y[0] + x[1] * y[1]) / (lx * ly);
    let chord = len(sub(b, a)).max(1e-9);
    // (a quarter and three quarters as well: an S has its middle on the chord)
    let off = |q: P| { let d = sub(q, a); ((d[0] * (b[1] - a[1]) - d[1] * (b[0] - a[0])) / chord).abs() };
    let far = off(m).max(off(at(u + 0.25 * (v - u)))).max(off(at(u + 0.75 * (v - u))));
    if deep < 9 && (far > OFF || cos < TURN || (far > 1e-4 && chord > LONG)) {
        part(at, u, a, 0.5 * (u + v), m, deep + 1, out);
        part(at, 0.5 * (u + v), m, v, b, deep + 1, out);
    } else {
        out.push(b);
    }
}

/// how far along each point is
pub fn along(p: &[P]) -> Vec<f64> {
    let mut l = vec![0.0; p.len()];
    for k in 1..p.len() { l[k] = l[k - 1] + dist(p[k - 1], p[k]); }
    l
}
/// the piece `s` lies in, and how far through it
fn piece(l: &[f64], s: f64) -> (usize, f64) {
    let k = l.partition_point(|&v| v <= s).clamp(1, l.len() - 1);
    (k, ((s - l[k - 1]) / (l[k] - l[k - 1]).max(1e-9)).clamp(0.0, 1.0))
}
pub fn at(p: &[P], l: &[f64], s: f64) -> P { let (k, t) = piece(l, s); mix(p[k - 1], p[k], t) }
/// the line from `a` to `b` metres along
pub fn slice(p: &[P], l: &[f64], a: f64, b: f64) -> Vec<P> {
    let mut out = vec![at(p, l, a)];
    for k in 0..p.len() { if l[k] > a + 0.01 && l[k] < b - 0.01 { out.push(p[k]); } }
    out.push(at(p, l, b));
    out
}
/// the nearest point of the line to `q` among what is `from` to `to` metres along: how far off, how far along, where
pub fn nearest(p: &[P], l: &[f64], q: P, from: f64, to: f64) -> Option<(f64, f64, P)> {
    let mut best: Option<(f64, f64, P)> = None;
    for k in 1..p.len() {
        if l[k] < from || l[k - 1] > to { continue; }
        let (a, d) = (p[k - 1], sub(p[k], p[k - 1]));
        let t = (((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]).max(1e-12)).clamp(0.0, 1.0);
        let s = (l[k - 1] + t * (l[k] - l[k - 1])).clamp(from.max(0.0), to.min(l[l.len() - 1]));
        let m = at(p, l, s);
        let o = dist(m, q);
        if best.is_none_or(|b| o < b.0) { best = Some((o, s, m)); }
    }
    best
}
/// a place on a line: where, its way, how far along
#[derive(Clone, Copy, Debug)]
pub struct Frame { pub p: P, pub t: P, pub s: f64 }
/// the line's points with the way through each (the mean of the two pieces that meet there)
pub fn frames(p: &[P]) -> Vec<Frame> {
    let l = along(p);
    (0..p.len()).map(|k| {
        let w = |a: usize, b: usize| { let d = sub(p[b], p[a]); let n = len(d).max(1e-9); [d[0] / n, d[1] / n] };
        let n = p.len();
        let t = if k == 0 { w(0, 1) } else if k == n - 1 { w(n - 2, n - 1) } else {
            let (a, b) = (w(k - 1, k), w(k, k + 1));
            let m = [a[0] + b[0], a[1] + b[1]];
            let q = len(m);
            if q > 1e-6 { [m[0] / q, m[1] / q] } else { a }
        };
        Frame { p: p[k], t, s: l[k] }
    }).collect()
}
pub fn frame_at(f: &[Frame], s: f64) -> Frame {
    let k = f.partition_point(|v| v.s <= s).clamp(1, f.len() - 1);
    let (a, b) = (f[k - 1], f[k]);
    let u = ((s - a.s) / (b.s - a.s).max(1e-9)).clamp(0.0, 1.0);
    let t = mix(a.t, b.t, u);
    let n = len(t).max(1e-9);
    Frame { p: mix(a.p, b.p, u), t: [t[0] / n, t[1] / n], s: a.s + u * (b.s - a.s) }
}
