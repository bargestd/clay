//! Accra's footbridges (docs/research/footbridges/README.md): six designs, and the stairs and ramps that lead up to
//! them, each along its own line. In the bridge's axes: u along the main span, v to its left, h over the walking
//! surface at the middle of the span.
//!
//!   ARCH    Mallam, Tetteh Quarshie and Shiashie (type A): a steel tube each side leaning in, tied overhead, on pairs of
//!           hangers in V's; dark edge beams, a ribbed steel floor on cross beams, four-legged braced towers at the ends
//!           and no pier in the road; concrete stairs, steel ramps on trestles
//!   TRUSS   Abeka-Lapaz and Tetegu (B): a low curved truss each side of the walkway on pairs of concrete vases
//!   STEEL   the two at Kaneshie (E): steel beams under the walkway, held on splayed steel legs; steel stairs
//!   GIRDER  the N1 (C, stairs only) and Madina to Adenta (D, folded ramps on arched spans): two concrete beams under a
//!           slab with a deep upstand, on hammerhead piers
//!   SLIM    Achimota to Ofankor (F): one slim humped beam on round columns, curved ramps, rails along
//!   BOX     the Tema interchange (G), from its drawing (JICA, table 2.2.2-36), whose ramp rule (a rest of 1.1 m every
//!           10 m) and column sizes the other concrete ones use too
use crate::parts::{dist, lerp, plan, Concrete, Frame, Panels, Steel, C, P};

pub const ARCH: u8 = 0;
const TRUSS: u8 = 1;
const STEEL: u8 = 2;
const GIRDER: u8 = 3;
const SLIM: u8 = 4;
const BOX: u8 = 5;

/// an end's stairs: none, to the left of the span (v+), to its right, both ways along the road, straight on, or along
/// the lines they have on the map
const LEFT: u8 = 1;
const RIGHT: u8 = 2;
const BOTH: u8 = 3;
const OUT: u8 = 4;
const MAP: u8 = 5;

const RAIL_BARS: u8 = 0;
const RAIL_LINES: u8 = 1;
const RAIL_MESH: u8 = 2;

/// (a little warmer than the plain concrete's: the bridges' is grey-buff in every picture)
pub const CONC: C = [222, 212, 196];

/// the order of `opt` (src/gen/structs.ts footbridge)
pub struct Opt {
    pub style: u8,
    pub deck_h: f32,
    pub rail: u8,
    pub pier: u8,
    pub slope: f32,
    pub legs: usize,
    pub stairs: [u8; 2],
    pub ramp: [u8; 2],
    pub width: f32,
    pub stair_w: f32,
    pub ramp_w: f32,
    pub paint: C,
}

/// a way up as the map has it: its end of the bridge, whether it is a ramp, and its line from the deck outwards
pub struct Way {
    pub end: usize,
    pub ramp: bool,
    pub line: Vec<[f32; 2]>,
}

/// the terrain round the bridge, sampled on a lattice in its axes
pub struct Ground<'a> {
    pub h: &'a [f32],
    pub u0: f32,
    pub v0: f32,
    pub nu: usize,
    pub cell: f32,
    /// the walking surface, over the sea
    pub z0: f32,
}

impl Ground<'_> {
    pub fn at(&self, u: f32, v: f32) -> f32 {
        let nv = self.h.len() / self.nu;
        let x = ((u - self.u0) / self.cell).clamp(0.0, self.nu as f32 - 1.001);
        let y = ((v - self.v0) / self.cell).clamp(0.0, nv as f32 - 1.001);
        let (i, j) = (x as usize, y as usize);
        let (fx, fy) = (x - i as f32, y - j as f32);
        let k = j * self.nu + i;
        let a = self.h[k] + (self.h[k + 1] - self.h[k]) * fx;
        let b = self.h[k + self.nu] + (self.h[k + self.nu + 1] - self.h[k + self.nu]) * fx;
        a + (b - a) * fy - self.z0
    }
}

pub struct Built {
    pub conc: Concrete,
    pub steel: Steel,
    pub rails: Panels,
}

struct B<'a> {
    o: &'a Opt,
    g: &'a Ground<'a>,
    c: Concrete,
    s: Steel,
    r: Panels,
    steel: bool,
    /// how far the deck's ends are under its middle, and its ends
    hump: f32,
    ends: [f32; 2],
}

/// `path`: the walkway's line on the map; `main`: the main span; `roads`: the carriageways under it along u
pub fn build(o: &Opt, path: &[[f32; 2]], main: [f32; 2], roads: &[[f32; 2]], ways: &[Way], g: &Ground) -> Built {
    let mut b = B { o, g, c: Concrete { tint: CONC, ..Default::default() }, s: Steel { paint: o.paint, ..Default::default() }, r: Panels::default(),
        steel: matches!(o.style, ARCH | TRUSS | STEEL), hump: 0.0, ends: [0.0; 2] };
    b.make(path, main, roads, ways);
    Built { conc: b.c, steel: b.s, rails: b.r }
}

/// the straight run of the walkway over the road: the points of the line about v = 0 round the middle (first, last)
fn straight(path: &[[f32; 2]]) -> (usize, usize) {
    let on = |p: &[f32; 2]| p[1].abs() < 2.6;
    let n = path.len();
    let mut mid = 0;
    for k in 1..n {
        if on(&path[k]) && on(&path[k - 1]) && (path[k - 1][0] <= 0.0) != (path[k][0] <= 0.0) {
            mid = k - 1;
        }
    }
    let (mut a, mut b) = (mid, (mid + 1).min(n - 1));
    while a > 0 && on(&path[a - 1]) && (path[a - 1][0] - path[a][0]).abs() > 0.5 { a -= 1; }
    while b + 1 < n && on(&path[b + 1]) && (path[b + 1][0] - path[b][0]).abs() > 0.5 { b += 1; }
    (a, b)
}

/// A line to walk along: its corners of more than 55 degrees kept sharp, the softer ones rounded off.
struct Line {
    p: Vec<[f32; 2]>,
    /// the distance to each point
    s: Vec<f32>,
    sharp: Vec<bool>,
}

/// A mapped way up that ends in a carriageway stops at its kerb (OSM joins its line to the road's middle), and a straight
/// stairs that leans over one goes down beside it.
fn beside(line: &mut Vec<[f32; 2]>, roads: &[[f32; 2]], w: f32, ramp: bool) {
    let m = if ramp { 0.6 } else { w * 0.5 + 0.4 };
    let inside = |u: f32| roads.iter().find(|r| u > r[0] - m && u < r[1] + m);
    if inside(line[0][0]).is_some() { return; }
    let n = line.len();
    if n == 2 {
        if let Some(r) = inside(line[1][0]) { line[1][0] = if line[0][0] < r[0] { r[0] - m } else { r[1] + m }; }
        return;
    }
    let Some(k) = (1..n).find(|k| inside(line[*k][0]).is_some()) else { return };
    let len = |q: &[[f32; 2]]| q.windows(2).map(|p| ((p[1][0] - p[0][0]).powi(2) + (p[1][1] - p[0][1]).powi(2)).sqrt()).sum::<f32>();
    // (one that runs in the road from early on is the map's, or a road that bends away: left as it is)
    if len(&line[..k]) < len(line) * 0.6 { return; }
    let (a, b, r) = (line[k - 1], line[k], *inside(line[k][0]).unwrap());
    let u = if a[0] < r[0] { r[0] - m } else { r[1] + m };
    let t = ((u - a[0]) / (b[0] - a[0])).clamp(0.05, 1.0);
    line.truncate(k);
    line.push([u, a[1] + (b[1] - a[1]) * t]);
}

fn turn(a: [f32; 2], b: [f32; 2], c: [f32; 2]) -> f32 {
    let (d0, d1) = ([b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]);
    (d0[0] * d1[1] - d0[1] * d1[0]).atan2(d0[0] * d1[0] + d0[1] * d1[1])
}

impl Line {
    fn new(line: &[[f32; 2]]) -> Line {
        let d = |a: [f32; 2], b: [f32; 2]| ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
        let mut q: Vec<[f32; 2]> = Vec::new();
        for p in line { if q.last().is_none_or(|l| d(*l, *p) > 0.25) { q.push(*p); } }
        let n = q.len();
        let (mut p, mut sharp) = (vec![q[0]], vec![false]);
        for k in 1..n {
            let t = if k + 1 < n { turn(q[k - 1], q[k], q[k + 1]).abs() } else { 0.0 };
            if t > 0.96 || t < 0.1 {
                p.push(q[k]);
                sharp.push(t > 0.96);
                continue;
            }
            // a soft corner: a curve from halfway to it to halfway from it (4 m at most)
            let (l0, l1) = (d(q[k - 1], q[k]), d(q[k], q[k + 1]));
            let cut = |o: [f32; 2], l: f32| { let f = (0.5f32).min(4.0 / l); [q[k][0] + (o[0] - q[k][0]) * f, q[k][1] + (o[1] - q[k][1]) * f] };
            let (a, b) = (cut(q[k - 1], l0), cut(q[k + 1], l1));
            for j in 0..=4 {
                let f = j as f32 / 4.0;
                let m = [0, 1].map(|i| (1.0 - f) * (1.0 - f) * a[i] + 2.0 * f * (1.0 - f) * q[k][i] + f * f * b[i]);
                if d(*p.last().unwrap(), m) > 0.05 { p.push(m); sharp.push(false); }
            }
        }
        let mut s = vec![0.0];
        for k in 1..p.len() { s.push(s[k - 1] + d(p[k - 1], p[k])); }
        Line { p, s, sharp }
    }

    fn len(&self) -> f32 { *self.s.last().unwrap() }

    /// on straight from its last point
    fn extend(&mut self, l: f32) {
        let n = self.p.len();
        let (a, b) = (self.p[n - 2], self.p[n - 1]);
        let k = l / (self.s[n - 1] - self.s[n - 2]).max(0.01);
        self.p[n - 1] = [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k];
        self.s[n - 1] += l;
    }

    /// the leg before point k longer by `l`, and what follows moved out with it
    fn lengthen(&mut self, k: usize, l: f32) {
        let n = self.left(k - 1);
        for q in &mut self.p[k..] { q[0] += n[1] * l; q[1] -= n[0] * l; }
        for s in &mut self.s[k..] { *s += l; }
    }

    fn left(&self, k: usize) -> [f32; 2] {
        let (a, b, l) = (self.p[k], self.p[k + 1], (self.s[k + 1] - self.s[k]).max(1e-6));
        [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    }

    /// the way's left at a point of it, longer at a corner so that its edges meet there
    fn knot(&self, k: usize) -> [f32; 2] {
        if k == 0 { return self.left(0); }
        if k + 1 == self.p.len() { return self.left(k - 1); }
        let (a, b) = (self.left(k - 1), self.left(k));
        let m = [a[0] + b[0], a[1] + b[1]];
        let d = (m[0] * a[0] + m[1] * a[1]).max(0.35);
        [m[0] / d, m[1] / d]
    }

    fn at(&self, s: f32) -> Frame {
        let n = self.p.len();
        let k = (1..n - 1).find(|k| s < self.s[*k] - 1e-3).unwrap_or(n - 1) - 1;
        if (s - self.s[k]).abs() <= 1e-3 { return Frame { p: self.p[k], n: self.knot(k) }; }
        let f = ((s - self.s[k]) / (self.s[k + 1] - self.s[k]).max(1e-6)).clamp(0.0, 1.0);
        let p = [0, 1].map(|i| self.p[k][i] + (self.p[k + 1][i] - self.p[k][i]) * f);
        let own = self.left(k);
        let a = if self.sharp[k] { own } else { self.knot(k) };
        let b = if self.sharp[k + 1] { own } else { self.knot(k + 1) };
        Frame { p, n: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] }
    }

    /// the way's direction at s
    fn dir(&self, s: f32) -> [f32; 2] {
        let n = self.p.len();
        let k = (1..n - 1).find(|k| s < self.s[*k] - 1e-3).unwrap_or(n - 1) - 1;
        let l = self.left(k);
        [l[1], -l[0]]
    }

    /// how wide a way along it can be: two lengths side by side keep clear of each other
    fn room(&self) -> f32 {
        let mut w = f32::INFINITY;
        for k in 1..self.p.len().saturating_sub(2) {
            if self.sharp[k] && self.sharp[k + 1]
                && turn(self.p[k - 1], self.p[k], self.p[k + 1]).signum() == turn(self.p[k], self.p[k + 1], self.p[k + 2]).signum() {
                w = w.min(self.s[k + 1] - self.s[k]);
            }
        }
        w
    }
}

/// a way up that is being built: a stairs or a ramp, where it leaves the deck and its half width there
struct Up {
    ramp: bool,
    fit: bool,
    line: Line,
    w: f32,
    end: usize,
}

/// a stairs' step, or its rest: from s to e along its line, its top at h (a step's: where it starts from)
struct Part {
    s: f32,
    e: f32,
    h: f32,
    rest: bool,
    corner: Option<f32>,
}

const RISER: f32 = 0.16;
const GOING: f32 = 0.3;
/// the slab under the steps
const WAIST: f32 = 0.24;

impl B<'_> {
    /// the walking surface along the deck
    fn z(&self, u: f32) -> f32 {
        let m = (self.ends[0] + self.ends[1]) * 0.5;
        let x = (u - m) / (self.ends[1] - m).max(1.0);
        -self.hump * x * x
    }

    fn make(&mut self, path: &[[f32; 2]], main: [f32; 2], roads: &[[f32; 2]], ways: &[Way]) {
        let o = self.o;
        let w = o.width;
        let (i0, i1) = straight(path);
        let at = [path[i0][0].min(main[0] - 0.3), path[i1][0].max(main[1] + 0.3)];
        // past the kerbs of the last carriageway, with room there for the ways up beside the road
        let edge = |u: f32, s: f32| roads.iter().find(|r| u > r[0] - 0.4 && u < r[1] + 0.4).map(|r| if s < 0.0 { r[0] - 0.4 } else { r[1] + 0.4 });
        let mut ups: Vec<Up> = Vec::new();
        let mut ends = at;
        for e in 0..2 {
            let out = if e == 0 { -1.0f32 } else { 1.0 };
            let far = |a: f32, b: f32| if e == 0 { a.min(b) } else { a.max(b) };
            // the ways at this end: from the map, or laid beside the road
            let mut list: Vec<(bool, bool, Vec<[f32; 2]>)> = Vec::new();
            for (ramp, how) in [(true, o.ramp[e]), (false, o.stairs[e])] {
                if how == MAP { list.extend(ways.iter().filter(|x| x.end == e && x.ramp == ramp).map(|x| (ramp, true, x.line.clone()))); }
                let width = if ramp { o.ramp_w } else { o.stair_w };
                for (side, bit) in [(1.0f32, LEFT), (-1.0, RIGHT)] {
                    if how != bit && how != BOTH { continue; }
                    // (a side that a ramp or stairs of the map's already leaves from is taken)
                    let taken = |l: &Vec<[f32; 2]>| (l[1][1] - l[0][1]) * side > 1.0;
                    let mut u = at[e];
                    if let Some(x) = edge(u - out * width * 0.5, out) { u = far(u, x + out * width * 0.5); }
                    if list.iter().any(|(r, _, l)| taken(l) && (l[0][0] - u).abs() < (if *r { o.ramp_w } else { o.stair_w } + width) * 0.5) { u += out * (o.ramp_w + o.stair_w) * 0.5 + out * 0.2; }
                    let line = if ramp { self.folded(u, side, out) } else { vec![[u, 0.0], [u, side * 30.0]] };
                    list.push((ramp, !ramp, line));
                }
                if how == OUT && !ramp { list.push((false, true, vec![[at[e], 0.0], [at[e] + out * 30.0, 0.0]])); }
            }
            for (ramp, fit, mut line) in list {
                let side = (line[1][1] - line[0][1]).abs() > (line[1][0] - line[0][0]).abs() * 0.7;
                let want = if ramp { o.ramp_w } else { o.stair_w };
                beside(&mut line, roads, want, ramp);
                let room = Line::new(&line).room();
                let width = want.min((room - 0.06).max(1.7)).min(if side { 9.0 } else { w });
                // (one that would come down in a carriageway is set back past its kerb, with the whole of its line)
                if side {
                    if let Some(x) = edge(line[0][0] - out * (width * 0.5 - 0.5), out) {
                        let du = x + out * width * 0.5 - line[0][0];
                        if du * out > 0.0 { for p in &mut line { p[0] += du; } }
                    }
                    ends[e] = far(ends[e], line[0][0] + out * width * 0.5);
                } else {
                    ends[e] = far(ends[e], line[0][0]);
                }
                ups.push(Up { ramp, fit, line: Line::new(&line), w: width, end: e });
            }
        }
        let [ua, ub] = ends;
        self.ends = ends;
        if o.style == SLIM { self.hump = 0.55; }

        let sup = self.supports(ua, ub, main, roads);
        self.deck(ua, ub, &sup);
        for (k, &u) in sup.iter().enumerate() {
            let top = self.z(u) - self.depth();
            self.pier(u, 0.0, [1.0, 0.0], top, k == 0 || k + 1 == sup.len());
        }
        match o.style {
            ARCH => self.arch(main[0].max(ua + 0.4), main[1].min(ub - 0.4), w),
            TRUSS => for k in 1..sup.len() { if sup[k] - sup[k - 1] > 13.0 { self.truss(sup[k - 1], sup[k], w); } },
            _ => {}
        }

        // the deck's upstands and rails, open where a way leaves it
        let (kb, kw) = (self.kerb(), if self.steel { 0.1 } else { 0.25 });
        for s in [-1.0f32, 1.0] {
            let mut gaps: Vec<[f32; 2]> = ups.iter().filter(|p| (p.line.p[1][1] - p.line.p[0][1]) * s > 0.0 && self.sideways(p))
                .map(|p| [p.line.p[0][0] - p.w * 0.5, p.line.p[0][0] + p.w * 0.5]).collect();
            gaps.push([ub, ub]);
            gaps.sort_by(|a, b| a[0].total_cmp(&b[0]));
            let mut from = ua;
            for g in gaps {
                if g[0] - from > 0.3 {
                    let n = if self.hump > 0.0 { ((g[0] - from) / 3.0).ceil() as usize } else { 1 };
                    let pts: Vec<[f32; 2]> = (0..=n).map(|k| { let u = from + (g[0] - from) * k as f32 / n as f32; [u, self.z(u)] }).collect();
                    for q in pts.windows(2) {
                        let (a, b, y) = ([q[0][0], s * (w - kw) * 0.5], [q[1][0], s * (w - kw) * 0.5], (q[0][1], q[1][1]));
                        if self.steel { let c = self.body(0.8); self.s.beam(a, b, kw, (y.0, y.0 + kb), (y.1, y.1 + kb), c); }
                        else { self.c.beam(a, b, kw, (y.0, y.0 + kb), (y.1, y.1 + kb), 1); }
                    }
                    let last = pts.len() - 1;
                    let rail: Vec<P> = pts.iter().enumerate().map(|(k, q)| [q[0] + if k == 0 { 0.06 } else if k == last { -0.06 } else { 0.0 }, s * (w * 0.5 - 0.12), q[1] + kb]).collect();
                    self.rail(&rail, 1.2 - kb, o.rail);
                }
                from = from.max(g[1]);
            }
        }
        for (e, u, out) in [(0usize, ua, -1.0f32), (1, ub, 1.0)] {
            if ups.iter().any(|p| p.end == e && !self.sideways(p)) { continue; }
            let z = self.z(u);
            let x = u - out * kw * 0.5;
            let (a, b) = ([x, -w * 0.5 + kw], [x, w * 0.5 - kw]);
            if self.steel { let c = self.body(0.8); self.s.beam(a, b, kw, (z, z + kb), (z, z + kb), c); } else { self.c.beam(a, b, kw, (z, z + kb), (z, z + kb), 1); }
            self.rail(&[[u - out * 0.12, -w * 0.5 + 0.12, z + kb], [u - out * 0.12, w * 0.5 - 0.12, z + kb]], 1.2 - kb, o.rail);
        }
        for p in ups {
            let from = if self.sideways(&p) { w * 0.5 } else { 0.0 };
            let h = self.z(p.line.p[0][0]);
            if p.ramp { self.ramp(p.line, p.w, from, h, p.fit); continue; }
            let mut line = p.line;
            line.extend(30.0);
            self.off_road(&mut line, p.w, from, h, roads);
            self.stair(line, p.w, from, h);
        }
    }

    /// whether a way leaves by the deck's side, not its end
    fn sideways(&self, p: &Up) -> bool {
        let (a, b) = (p.line.p[0], p.line.p[1]);
        (b[1] - a[1]).abs() > (b[0] - a[0]).abs() * 0.7
    }

    /// a ramp's line laid beside the road: so many lengths there and back, or round a curve on the slim design
    fn folded(&self, u: f32, side: f32, out: f32) -> Vec<[f32; 2]> {
        let o = self.o;
        let (w, rw) = (o.width, o.ramp_w);
        let drop = -self.g.at(u + out * 4.0, side * 18.0);
        let need = drop / o.slope * 1.11 + 2.0;
        let legs = o.legs.clamp(1, 6);
        let mut line = vec![[u, 0.0]];
        if o.style == SLIM && legs > 1 {
            let r = 6.5f32;
            let l = ((need - r * std::f32::consts::PI) * 0.5).max(2.0);
            for k in 0..=8 {
                let a = std::f32::consts::PI * k as f32 / 8.0;
                line.push([u + out * r * (1.0 - a.cos()), side * (w * 0.5 + l + r * a.sin())]);
            }
            line.push([u + out * r * 2.0, side * (w * 0.5)]);
            return line;
        }
        let len = need / legs as f32 + rw;
        let (near, far) = (side * (w * 0.5 + 1.0 + rw * 0.5), side * (w * 0.5 + len));
        for k in 0..legs {
            let x = u + out * k as f32 * (rw + 0.3);
            if k > 0 { line.push([x, if k % 2 == 1 { far } else { near }]); }
            line.push([x, if k % 2 == 0 { far } else { near }]);
        }
        line
    }

    /// structural depth under the walking surface
    fn depth(&self) -> f32 {
        match self.o.style { ARCH => 0.52, TRUSS => 0.5, STEEL => 0.72, SLIM => 1.0, GIRDER => 1.3, _ => 1.4 }
    }
    /// the deck's upstand under its rails
    fn kerb(&self) -> f32 {
        match self.o.style { GIRDER => 0.5, SLIM | BOX => 0.25, _ => 0.12 }
    }

    /// where the deck is held: near its ends, between carriageways, and no span longer than the design can take
    fn supports(&self, ua: f32, ub: f32, main: [f32; 2], roads: &[[f32; 2]]) -> Vec<f32> {
        let mut rs: Vec<[f32; 2]> = roads.iter().filter(|r| r[1] > ua && r[0] < ub).copied().collect();
        rs.sort_by(|a, b| a[0].total_cmp(&b[0]));
        let mut on: Vec<[f32; 2]> = Vec::new();
        for r in rs {
            match on.last_mut() { Some(l) if r[0] < l[1] + 0.9 => l[1] = l[1].max(r[1]), _ => on.push(r) }
        }
        let free = |u: f32| !on.iter().any(|r| u > r[0] - 0.6 && u < r[1] + 0.6);
        let arch = self.o.style == ARCH;
        let mut at: Vec<f32> = vec![ua + 1.0, ub - 1.0];
        if arch { at.extend([main[0], main[1]]); }
        for k in 1..on.len() {
            let m = (on[k - 1][1] + on[k][0]) * 0.5;
            if !(arch && m > main[0] - 1.0 && m < main[1] + 1.0) { at.push(m); }
        }
        if self.o.style == TRUSS {
            // (its spans are as long as they can be: one where it fits, else two that meet on the gap nearest the middle)
            let mid = (ua + ub) * 0.5;
            let m = at.drain(2..).min_by(|a, b| (a - mid).abs().total_cmp(&(b - mid).abs()));
            if ub - ua > 50.0 { at.extend(m); }
        }
        at.retain(|u| *u > ua + 0.5 && *u < ub - 0.5);
        at.sort_by(f32::total_cmp);
        // (two closer than 6 m: the one clear of a road stays, the ends first)
        let mut out: Vec<f32> = Vec::new();
        for (k, u) in at.iter().enumerate() {
            match out.last().copied() {
                Some(l) if u - l < 6.0 => if k + 1 == at.len() || (!free(l) && free(*u)) { if out.len() > 1 { out.pop(); } out.push(*u); },
                _ => out.push(*u),
            }
        }
        // a long span over open ground gets a pier in it
        let most = match self.o.style { ARCH => 14.0, TRUSS => 49.0, STEEL => 22.0, _ => 27.0 };
        let mut more = Vec::new();
        for p in out.windows(2) {
            if arch && p[0] < main[0] + 1.0 && p[1] > main[1] - 1.0 { continue; }
            let n = ((p[1] - p[0]) / most).ceil() as usize;
            for k in 1..n { let u = p[0] + (p[1] - p[0]) * k as f32 / n as f32; if free(u) { more.push(u); } }
        }
        out.extend(more);
        out.sort_by(f32::total_cmp);
        out
    }

    fn deck(&mut self, ua: f32, ub: f32, sup: &[f32]) {
        let (w, dp) = (self.o.width, self.depth());
        self.c.g = self.g.at((ua + ub) * 0.5, 0.0);
        if !self.steel {
            // a length between each two piers, with a joint over each
            let mut cut: Vec<f32> = vec![ua];
            if sup.len() > 2 { cut.extend(&sup[1..sup.len() - 1]); }
            cut.push(ub);
            for p in cut.windows(2) {
                let (a, b) = (p[0] + if p[0] > ua { 0.015 } else { 0.0 }, p[1] - if p[1] < ub { 0.015 } else { 0.0 });
                // (a humped deck is laid in short lengths)
                let m = if self.hump > 0.0 { ((b - a) / 3.0).ceil() as usize } else { 1 };
                for j in 0..m {
                    let (a, b) = (a + (b - a) * j as f32 / m as f32, a + (b - a) * (j + 1) as f32 / m as f32);
                    let (za, zb) = (self.z(a), self.z(b));
                    let ends = if j > 0 { 1 << 14 } else { 0 } | if j + 1 < m { 1 << 15 } else { 0 };
                    // the slab, its edge a little deeper at the girder than at its lip
                    let ring = |u: f32, z: f32| [[u, -w * 0.5, z - 0.25], [u, -w * 0.5 + 0.5, z - 0.32], [u, w * 0.5 - 0.5, z - 0.32], [u, w * 0.5, z - 0.25], [u, w * 0.5, z], [u, -w * 0.5, z]];
                    self.c.prism(&ring(a, za), &ring(b, zb), ends);
                    if self.o.style != GIRDER {
                        let (f, t) = if self.o.style == BOX { (0.75, 1.0) } else { (0.62, 0.72) };
                        let ring = |u: f32, z: f32| [[u, -f, z - dp], [u, f, z - dp], [u, t, z - 0.3], [u, -t, z - 0.3]];
                        self.c.prism(&ring(a, za), &ring(b, zb), 1 << 2 | ends);
                        continue;
                    }
                    for s in [-1.0f32, 1.0] {
                        let v = s * (w * 0.5 - 0.68);
                        self.c.beam([a + 0.02, v], [b - 0.02, v], 0.34, (-dp + 0.24, -0.3), (-dp + 0.24, -0.3), 1 << 2);
                        self.c.beam([a + 0.02, v], [b - 0.02, v], 0.62, (-dp, -dp + 0.26), (-dp, -dp + 0.26), 0);
                    }
                    // the beams tied across every 6 m or so
                    let n = ((b - a) / 6.0).round().max(1.0) as usize;
                    for k in 0..=n {
                        let u = (a + 0.2) + (b - a - 0.4) * k as f32 / n as f32;
                        self.c.beam([u, -w * 0.5 + 0.8], [u, w * 0.5 - 0.8], 0.22, (-dp + 0.3, -0.3), (-dp + 0.3, -0.3), 1 << 2 | 3 << 14);
                    }
                }
            }
        } else {
            let c = self.body(0.62);
            self.c.prism(&[[ua, -w * 0.5 + 0.06, -0.1], [ua, w * 0.5 - 0.06, -0.1], [ua, w * 0.5 - 0.06, 0.0], [ua, -w * 0.5 + 0.06, 0.0]],
                &[[ub, -w * 0.5 + 0.06, -0.1], [ub, w * 0.5 - 0.06, -0.1], [ub, w * 0.5 - 0.06, 0.0], [ub, -w * 0.5 + 0.06, 0.0]], 1);
            self.floor([ua, 0.0], [ub, 0.0], w, 0.0, 0.0);
            let brackets = self.o.style == STEEL;
            let in_ = if brackets { w * 0.5 - 0.62 } else { w * 0.5 - 0.06 };
            for s in [-1.0f32, 1.0] {
                self.s.ibeam([ua, s * in_], [ub, s * in_], 0.26, (-dp, if brackets { -0.16 } else { 0.1 }), (-dp, if brackets { -0.16 } else { 0.1 }), c);
                if brackets {
                    // the walkway's edge, and the brackets that carry it out past the girder
                    self.s.beam([ua, s * (w * 0.5 - 0.03)], [ub, s * (w * 0.5 - 0.03)], 0.06, (-0.2, 0.1), (-0.2, 0.1), c);
                    let n = ((ub - ua) / 1.5).round() as usize;
                    for k in 0..=n {
                        let u = ua + 0.1 + (ub - ua - 0.2) * k as f32 / n as f32;
                        let at = |d: f32| [[u + d, s * in_, -0.7], [u + d, s * (w * 0.5 - 0.05), -0.22], [u + d, s * (w * 0.5 - 0.05), -0.14], [u + d, s * in_, -0.14]];
                        self.s.prism(&at(-0.02), &at(0.02), 0, c);
                        // (the girder's stiffener behind it)
                        self.s.beam([u, s * (in_ - 0.12)], [u, s * (in_ + 0.12)], 0.02, (-dp + 0.04, -0.18), (-dp + 0.04, -0.18), c);
                    }
                }
            }
            // cross beams, and flat braces between them
            let n = ((ub - ua) / 2.6).round() as usize;
            let d2 = self.body(0.5);
            for k in 0..=n {
                let u = ua + 0.1 + (ub - ua - 0.2) * k as f32 / n as f32;
                self.s.ibeam([u, -in_], [u, in_], 0.14, (-0.42, -0.18), (-0.42, -0.18), d2);
                if k < n {
                    let u1 = ua + 0.1 + (ub - ua - 0.2) * (k + 1) as f32 / n as f32;
                    let s = if k % 2 == 0 { 1.0 } else { -1.0 };
                    self.s.bar([u, -in_ * s, -0.4], [u1, in_ * s, -0.4], 0.09, 0.02, false, d2);
                }
            }
        }
    }

    /// the ribbed steel sheet a steel walkway's floor is poured on, seen from below: its ribs run along the span
    fn floor(&mut self, a: [f32; 2], b: [f32; 2], w: f32, ha: f32, hb: f32) {
        let (du, dv) = (b[0] - a[0], b[1] - a[1]);
        let l = (du * du + dv * dv).sqrt().max(1e-6);
        let n = [-dv / l, du / l];
        let c = self.body(0.72);
        let ribs = ((w - 0.3) / 0.3) as usize;
        for k in 0..ribs {
            let v = -(ribs as f32) * 0.15 + 0.15 + k as f32 * 0.3;
            let at = |p: [f32; 2], h: f32| [0.07f32, 0.11, -0.11, -0.07].map(|x| {
                let low = x.abs() < 0.1;
                [p[0] + n[0] * (v + x), p[1] + n[1] * (v + x), h - if low { 0.17 } else { 0.1 }]
            });
            self.s.prism(&at(a, ha), &at(b, hb), 1 << 1 | 3 << 14, c);
        }
        // (the flat of the sheet between the ribs)
        let at = |p: [f32; 2], h: f32| [[p[0] - n[0] * w * 0.48, p[1] - n[1] * w * 0.48, h - 0.105], [p[0] + n[0] * w * 0.48, p[1] + n[1] * w * 0.48, h - 0.105],
            [p[0] + n[0] * w * 0.48, p[1] + n[1] * w * 0.48, h - 0.1], [p[0] - n[0] * w * 0.48, p[1] - n[1] * w * 0.48, h - 0.1]];
        self.s.prism(&at(a, ha), &at(b, hb), 0b1110 | 3 << 14, c);
    }

    /// the steel bowstring over the main span: one tube each side, leaning in to the crown
    fn arch(&mut self, ua: f32, ub: f32, w: f32) {
        let l = ub - ua;
        let rise = (l * 0.18).clamp(5.2, 9.0);
        let (foot, crown) = (w * 0.5 + 0.34, w * 0.5 * 0.55);
        let z = |u: f32| { let x = (u - ua) / l * 2.0 - 1.0; rise * (1.0 - x * x) - 0.12 };
        let y = |u: f32| foot + (crown - foot) * (z(u) / rise).clamp(0.0, 1.0);
        let c = self.s.shade(1.0);
        let on = |u: f32, s: f32| -> P { [u, s * y(u), z(u)] };
        let n = 24;
        let nodes = 5;
        for s in [-1.0f32, 1.0] {
            let pts: Vec<P> = (0..=n).map(|k| on(ua + l * k as f32 / n as f32, s)).collect();
            self.s.tube(&pts, 0.225, 14, c);
            // the bolted flanges where its lengths meet
            for f in [0.16f32, 0.33, 0.5, 0.67, 0.84] {
                let (a, b) = (on(ua + l * f - 0.05, s), on(ua + l * f + 0.05, s));
                self.s.tube(&[a, b], 0.31, 14, c);
                for (p, q) in [(b, a), (a, b)] { self.s.disc(q, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], 0.31, 14, c); }
            }
            // hangers in V's from five places on the arch, meeting at the deck
            let foot_at = |k: f32| ua + l * k / nodes as f32;
            for k in 0..nodes {
                let t = on(foot_at(k as f32 + 0.5), s);
                for f in [k as f32, k as f32 + 1.0] {
                    let f = f.clamp(0.28, nodes as f32 - 0.28);
                    self.s.tube(&[[foot_at(f), s * (w * 0.5 + 0.12), 0.06], [t[0], t[1], t[2] - 0.1]], 0.055, 8, c);
                }
                self.s.bar([t[0] - 0.22, t[1], t[2] - 0.3], [t[0] + 0.22, t[1], t[2] - 0.3], 0.03, 0.26, true, c);
            }
            // where it lands on the beam
            for u in [ua, ub] { self.s.beam([u - 0.5, s * foot], [u + 0.5, s * foot], 0.56, (-0.5, 0.14), (-0.5, 0.14), c); }
        }
        // tied overhead between two heavy cross tubes, with a light ladder of zig-zags between
        let m = (l / 2.6).round() as usize;
        let up: Vec<f32> = (1..m).map(|k| ua + l * k as f32 / m as f32).filter(|u| z(*u) > 3.1).collect();
        for (k, &u) in up.iter().enumerate() {
            let heavy = k == 0 || k + 1 == up.len();
            self.s.tube(&[on(u, -1.0), on(u, 1.0)], if heavy { 0.16 } else { 0.045 }, if heavy { 12 } else { 6 }, c);
            if k > 0 { let s = if k % 2 == 0 { 1.0 } else { -1.0 }; self.s.tube(&[on(up[k - 1], -s), on(u, s)], 0.04, 6, c); }
        }
    }

    /// a low curved truss each side of the walkway over one span
    fn truss(&mut self, ua: f32, ub: f32, w: f32) {
        let l = ub - ua;
        let rise = (l * 0.05).clamp(1.75, 2.3);
        // (its top chord runs down to the deck at both ends, flatter in the middle)
        let z = |u: f32| { let x = ((u - ua) / l * 2.0 - 1.0).abs(); 0.1 + rise * (1.0 - x.powf(2.4)) };
        let c = self.s.shade(0.86);
        let n = ((l / 2.2).round() as usize).max(4) & !1;
        let u = |k: f32| ua + l * k / n as f32;
        for s in [-1.0f32, 1.0] {
            let v = s * (w * 0.5 + 0.14);
            let m = n * 2;
            for k in 0..m { let (a, b) = (ua + l * k as f32 / m as f32, ua + l * (k + 1) as f32 / m as f32); self.s.bar([a, v, z(a)], [b, v, z(b)], 0.3, 0.2, false, c); }
            for k in 0..n / 2 {
                let m = u(k as f32 * 2.0 + 1.0);
                for e in [u(k as f32 * 2.0), u(k as f32 * 2.0 + 2.0)] { self.s.bar([e, v, 0.0], [m, v, z(m) - 0.08], 0.16, 0.12, false, c); }
            }
            // the bottom chord, and the plates that close its ends
            self.s.beam([ua - 0.3, v], [ub + 0.3, v], 0.26, (-0.42, 0.0), (-0.42, 0.0), c);
            for (e, d) in [(ua, 1.0f32), (ub, -1.0)] {
                let q = e + d * 0.95;
                let ring = |y: f32| [[e - d * 0.3, y, -0.4], [q, y, 0.0], [q, y, z(q)], [e - d * 0.3, y, 0.2]];
                self.s.prism(&ring(v - 0.04), &ring(v + 0.04), 0, c);
            }
        }
    }

    /// a support under the walkway at (u, v), the walkway running along `d`, its underside at `top`
    fn pier(&mut self, u: f32, v: f32, d: [f32; 2], top: f32, end: bool) {
        let g = self.g.at(u, v);
        if top - g < 0.9 { return; }
        let w = self.o.width;
        // 1 hammerhead, 2 round, 3 vases, 4 a braced tower, 5 splayed steel legs, 6 steel box columns
        let kind = if self.o.pier > 0 { self.o.pier } else { match self.o.style { ARCH => 4, GIRDER => 1, TRUSS => 3, STEEL => 5, _ => 2 } };
        self.c.g = g;
        let n = [-d[1], d[0]];
        match kind {
            1 => {
                // a broad column splayed out, its lower corners cut off, to a deep block the beams sit on
                let (h1, h0) = (top - 0.06, top - 0.95);
                self.c.block(u, v, d, 0.95, 1.5, 0.95, 1.5, g - 0.4, h0 - 0.6, 1 << 14 | 1 << 15);
                self.c.block(u, v, d, 0.95, 1.5, 1.15, w + 0.1, h0 - 0.6, h0, 3 << 14);
                self.c.block(u, v, d, 1.15, w + 0.1, 1.15, w + 0.1, h0, h1, 1 << 14);
                for s in [-1.0f32, 1.0] { let o = s * (w * 0.5 - 0.68); self.c.block(u + n[0] * o, v + n[1] * o, d, 0.5, 0.45, 0.5, 0.45, h1, top, 1 << 14); }
            }
            2 => {
                let r = if self.o.style == SLIM { 0.4 } else { 0.5 };
                self.c.column(u, v, r, r, g - 0.4, top - 0.35, 20);
                self.c.block(u, v, d, r * 2.2, 1.5, r * 2.2, 1.5, top - 0.35, top, 0);
            }
            3 => {
                // a pair, narrow at the waist and wider to the head and the foot
                let waist = g + (top - g) * 0.42;
                for s in [-1.0f32, 1.0] {
                    let o = s * (w * 0.5 - 0.35);
                    let (x, y) = (u + n[0] * o, v + n[1] * o);
                    let cut = [(g - 0.4, 1.05f32), (g + 0.25, 1.05), (waist, 0.68), (waist + 0.6, 0.7), (top - 0.35, 1.2), (top, 1.2)];
                    for k in 1..cut.len() {
                        let (a, b) = (cut[k - 1], cut[k]);
                        self.c.block(x, y, d, 0.75, a.1, 0.75, b.1, a.0, b.0, 1 << 14 | if k + 1 < cut.len() { 1 << 15 } else { 0 });
                    }
                }
            }
            5 | 6 => {
                let c = self.s.shade(0.8);
                self.c.block(u, v, d, 1.2, w * 0.95, 1.2, w * 0.95, g - 0.4, g + 0.12, 1 << 14);
                let (lo, hi, hh) = if kind == 5 { (w * 0.5 - 0.1, 0.55, top - 0.5) } else { (w * 0.5 - 0.75, w * 0.5 - 0.75, top - 0.45) };
                for s in [-1.0f32, 1.0] {
                    let (a, b) = (s * lo, s * hi);
                    let (l, t) = if kind == 5 { (0.38, 0.36) } else { (0.85, 0.55) };
                    let foot = plan(u + n[0] * a, v + n[1] * a, d, l, t, g + 0.1);
                    let head = plan(u + n[0] * b, v + n[1] * b, d, l, t, hh);
                    self.s.prism(&foot, &head, 3 << 14, c);
                    if kind == 6 {
                        // (its ribs)
                        for k in -1..=1 { let o = b + s * (t * 0.5 + 0.03); let q = k as f32 * 0.28;
                            self.s.bar([u + n[0] * o + d[0] * q, v + n[1] * o + d[1] * q, g + 0.1], [u + n[0] * o + d[0] * q, v + n[1] * o + d[1] * q, hh], 0.06, 0.06, false, c); }
                    }
                }
                // the crosshead, its lower corners cut
                let at = |q: f32| -> [P; 6] { [(-w * 0.5 + 0.25, hh + 0.3), (-0.95, hh - 0.02), (0.95, hh - 0.02), (w * 0.5 - 0.25, hh + 0.3), (w * 0.5 - 0.25, top), (-w * 0.5 + 0.25, top)]
                    .map(|(y, h): (f32, f32)| [u + d[0] * q + n[0] * y, v + d[1] * q + n[1] * y, h]) };
                self.s.prism(&at(-0.28), &at(0.28), 0, c);
            }
            _ => self.tower(u, v, d, g, top, if end { 2.0 } else { 2.4 }),
        }
    }

    /// the paint of the beams, towers and bents: on the arch design much darker than its tubes
    fn body(&self, k: f32) -> C { self.s.shade(if self.o.style == ARCH { k * 0.68 } else { k }) }

    /// a braced steel tower on four legs (`l` along the walkway), each leg on a concrete pad
    fn tower(&mut self, u: f32, v: f32, d: [f32; 2], g: f32, top: f32, l: f32) {
        let w = self.o.width - 0.3;
        let c = self.body(0.8);
        let foot = plan(u, v, d, l, w, g + 0.25);
        let head = plan(u, v, d, l, w, top - 0.2);
        for k in 0..4 {
            self.s.bar(foot[k], head[k], 0.2, 0.2, false, c);
            self.c.block(foot[k][0], foot[k][1], d, 0.7, 0.7, 0.6, 0.6, g - 0.4, g + 0.27, 1 << 14);
        }
        let n = ((top - g) / 3.0).round().max(1.0) as usize;
        for j in 0..n {
            for k in 0..4 {
                let (a, b) = (k, (k + 1) % 4);
                let at = |i: usize, f: f32| lerp(foot[i], head[i], f);
                let (f0, f1) = ((j as f32 + 0.04) / n as f32, (j as f32 + 0.98) / n as f32);
                self.s.bar(at(a, f0), at(b, f1), 0.08, 0.08, false, c);
                self.s.bar(at(b, f0), at(a, f1), 0.08, 0.08, false, c);
                self.s.bar(at(a, f1), at(b, f1), 0.12, 0.16, false, c);
            }
        }
        for s in [-0.5f32, 0.5] {
            let (cu, cv) = (u + d[0] * l * s, v + d[1] * l * s);
            let o = [-d[1] * (w * 0.5 + 0.2), d[0] * (w * 0.5 + 0.2)];
            self.s.ibeam([cu - o[0], cv - o[1]], [cu + o[0], cv + o[1]], 0.2, (top - 0.24, top), (top - 0.24, top), c);
        }
    }

    /// a steel bent under a steel ramp: two legs, braced
    fn bent(&mut self, u: f32, v: f32, d: [f32; 2], top: f32, w: f32) {
        let g = self.g.at(u, v);
        if top - g < 0.5 { return; }
        let c = self.body(0.8);
        self.c.g = g;
        let o = [-d[1] * (w * 0.5 - 0.15), d[0] * (w * 0.5 - 0.15)];
        let (a, b) = ([u - o[0], v - o[1]], [u + o[0], v + o[1]]);
        for p in [a, b] {
            self.s.bar([p[0], p[1], g + 0.1], [p[0], p[1], top - 0.15], 0.16, 0.16, false, c);
            self.c.block(p[0], p[1], d, 0.6, 0.6, 0.5, 0.5, g - 0.3, g + 0.14, 1 << 14);
        }
        self.s.ibeam(a, b, 0.16, (top - 0.2, top), (top - 0.2, top), c);
        let n = ((top - g) / 2.8).round() as usize;
        for j in 0..n {
            let (h0, h1) = (g + 0.2 + (top - g - 0.4) * j as f32 / n as f32, g + 0.2 + (top - g - 0.4) * (j + 1) as f32 / n as f32);
            self.s.bar([a[0], a[1], h0], [b[0], b[1], h1], 0.07, 0.07, false, c);
            self.s.bar([b[0], b[1], h0], [a[0], a[1], h1], 0.07, 0.07, false, c);
        }
    }

    /// A railing along a line of points (its foot), `post` high: upright bars, rails along, or welded mesh.
    fn rail(&mut self, pts: &[P], post: f32, kind: u8) {
        // (points on a straight line say nothing)
        let mut q: Vec<P> = Vec::with_capacity(pts.len());
        for p in pts {
            if q.last().is_some_and(|l| dist(*l, *p) < 0.02) { continue; }
            if q.len() > 1 {
                let (a, b) = (q[q.len() - 2], q[q.len() - 1]);
                let (l0, l1) = (dist(a, b), dist(b, *p));
                let off: f32 = (0..3).map(|i| ((b[i] - a[i]) / l0 - (p[i] - b[i]) / l1).powi(2)).sum();
                if off < 2e-4 { q.pop(); }
            }
            q.push(*p);
        }
        if q.len() < 2 { return; }
        let c = self.s.shade(1.0);
        let post = if kind == RAIL_MESH { post + 0.6 } else { post };
        let up = |p: P, h: f32| [p[0], p[1], p[2] + h];
        let whole: f32 = q.windows(2).map(|p| dist(p[0], p[1])).sum();
        let bays = (whole / 1.9).ceil().max(1.0);
        let (mut next, mut along) = (0.0f32, 0.0f32);
        for k in 1..q.len() {
            let (a, b) = (q[k - 1], q[k]);
            let l = dist(a, b);
            while next <= along + l + 1e-3 {
                let p = lerp(a, b, ((next - along) / l).clamp(0.0, 1.0));
                self.s.bar(up(p, -0.04), up(p, post), 0.06, 0.06, false, c);
                next += whole / bays;
            }
            self.s.bar(up(a, post), up(b, post), 0.07, 0.05, true, c);
            match kind {
                RAIL_BARS => {
                    self.s.bar(up(a, 0.1), up(b, 0.1), 0.04, 0.035, false, c);
                    self.r.quad(up(a, 0.1), up(b, 0.1), post - 0.12, along, 0.0, c);
                }
                RAIL_LINES => for f in [0.25f32, 0.5, 0.75] { self.s.bar(up(a, post * f), up(b, post * f), 0.045, 0.045, false, c); },
                _ => {
                    self.s.bar(up(a, 1.0), up(b, 1.0), 0.045, 0.045, false, c);
                    self.r.quad(up(a, 0.05), up(b, 0.05), post - 0.07, along, 1.0, c);
                }
            }
            along += l;
        }
    }

    /// Where a stairs goes down along a line from `s0` on it, at `h0`: steps of 0.16 by 0.30 m in flights of at most
    /// fourteen, a level rest between them and at each corner of the line, and on past the line's end to the ground.
    fn steps(&self, line: &Line, w: f32, s0: f32, h0: f32) -> (Vec<Part>, f32, f32) {
        let drop = |s: f32, h: f32| { let p = line.at(s.min(line.len())).p; h - self.g.at(p[0], p[1]) };
        let total = (drop(s0 + 14.0, h0) / RISER).ceil().max(3.0) as usize;
        let most = total.div_ceil(total.div_ceil(14));
        // the corners: level from half a width before to half a width after
        let corners: Vec<f32> = (1..line.p.len() - 1).filter(|k| line.sharp[*k]).map(|k| line.s[k]).collect();
        let (mut s, mut h, mut run) = (s0, h0, 0usize);
        let mut parts = Vec::new();
        while s < line.len() - 1.0 {
            let corner = corners.iter().copied().find(|c| *c + w * 0.5 > s + 0.01).filter(|c| c - w * 0.5 < s + GOING - 0.01);
            if corner.is_some() || run >= most {
                let e = corner.map_or(s + 1.2, |c| (c + w * 0.5).max(s + 0.3));
                parts.push(Part { s, e, h, rest: true, corner });
                (s, run) = (e, 0);
                if drop(s, h) < RISER { break; }
            } else {
                parts.push(Part { s, e: s + GOING, h, rest: false, corner: None });
                (s, h, run) = (s + GOING, h - RISER, run + 1);
                if drop(s, h) < RISER * 0.8 { break; }
            }
        }
        (parts, s, h)
    }

    /// A stairs that would come down in a carriageway goes further along the road before it turns to it.
    fn off_road(&self, line: &mut Line, w: f32, s0: f32, h0: f32, roads: &[[f32; 2]]) {
        for _ in 0..4 {
            let Some(k) = (1..line.p.len() - 1).rev().find(|k| line.sharp[*k]) else { return };
            let foot = self.steps(line, w, s0, h0).1 + 0.7;
            let (p, d) = (line.at(foot).p, line.dir(foot));
            if d[0].abs() < 0.3 { return; }
            // (the kerb it comes to first, seen from the corner it turns at)
            let over = roads.iter().map(|r| if d[0] > 0.0 { [r[0] - 0.5, r[1]] } else { [r[1] + 0.5, r[0]] })
                .filter(|r| (line.p[k][0] - r[0]) * d[0].signum() < 0.0).map(|r| (p[0] - r[0]) / d[0]).fold(0.0f32, f32::max);
            if over < 0.05 { return; }
            line.lengthen(k, over);
        }
    }

    fn stair(&mut self, line: Line, w: f32, s0: f32, h0: f32) {
        let steel = self.o.style == STEEL;
        let (parts, s_end, h_end) = self.steps(&line, w, s0, h0);
        let mut edge: Vec<(f32, f32)> = vec![(s0, h0)];
        let mut flight = (s0, h0);
        let end_flight = |b: &mut Self, f: (f32, f32), s: f32, h: f32| {
            if !steel || s - f.0 < 0.2 { return; }
            let c = b.s.shade(0.62);
            let n = ((s - f.0) / 1.5).ceil() as usize;
            for k in 0..n {
                let at = |k: usize| { let t = k as f32 / n as f32; (line.at(f.0 + (s - f.0) * t - if k == n { 0.01 } else { 0.0 }), f.1 + (h - f.1) * t) };
                let ((fa, ha), (fb, hb)) = (at(k), at(k + 1));
                for o in [-w * 0.5, w * 0.5 - 0.06] { b.s.prism(&fa.ring(o, o + 0.06, (ha - 0.34, ha + 0.06)), &fb.ring(o, o + 0.06, (hb - 0.34, hb + 0.06)), 0, c); }
            }
        };
        for q in &parts {
            let (s, e, h) = (q.s, q.e, q.h);
            if q.rest {
                // a rest: round a corner, or straight on
                end_flight(self, flight, s, h);
                let mut st = vec![s];
                if let Some(c) = q.corner { if c > s + 0.02 { st.push(c); } }
                st.push(e);
                let t = if steel { 0.16 } else { RISER + WAIST };
                let m = q.corner.map_or((s + e) * 0.5, |c| c.max(s));
                let (p, d) = (line.at(m).p, line.dir(s + 0.01));
                self.c.g = self.g.at(p[0], p[1]);
                for q in st.windows(2) {
                    let (a, b) = (line.at(q[0]).ring(-w * 0.5, w * 0.5, (h - t, h)), line.at(q[1]).ring(-w * 0.5, w * 0.5, (h - t, h)));
                    if steel { let c = self.s.shade(0.62); self.s.prism(&a, &b, 0, c); } else { self.c.prism(&a, &b, 0); }
                    edge.push((q[1], h));
                }
                self.prop(p, d, h - t, w);
                flight = (e, h);
                continue;
            }
            let t = h - RISER;
            let (a, b) = (line.at(s), line.at(e));
            let p = line.at((s + e) * 0.5).p;
            self.c.g = self.g.at(p[0], p[1]);
            if steel {
                let c = self.s.shade(0.7);
                self.s.prism(&a.ring(-w * 0.5 + 0.05, w * 0.5 - 0.05, (t - 0.05, t)), &b.ring(-w * 0.5 + 0.05, w * 0.5 - 0.05, (t - 0.05, t)), 0, c);
            } else {
                // the step and its share of the sloping slab under it (its back is inside the step above)
                let low = self.c.g - 0.3;
                let (ua, ub) = ((t - WAIST).max(low), (t - RISER - WAIST).max(low.min(t - RISER - WAIST)));
                self.c.prism(&a.ring(-w * 0.5, w * 0.5, (ua, t)), &b.ring(-w * 0.5, w * 0.5, (ub, t)), 1 << 14);
            }
            edge.push((e, t));
        }
        end_flight(self, flight, s_end, h_end);
        let s = s_end;
        // where they meet the ground: a slab under the last steps
        {
            let (a, b) = (line.at((s - 0.7).max(s0)), line.at(s + 0.6));
            let g = self.g.at(a.p[0], a.p[1]).min(self.g.at(b.p[0], b.p[1]));
            self.c.g = g;
            self.c.prism(&a.ring(-w * 0.5 - 0.05, w * 0.5 + 0.05, (g - 0.4, g + 0.06)), &b.ring(-w * 0.5 - 0.05, w * 0.5 + 0.05, (g - 0.4, g + 0.06)), 1);
        }
        for o in [-w * 0.5 + 0.08, w * 0.5 - 0.08] {
            let pts: Vec<P> = edge.iter().map(|(s, h)| line.at(*s).at(o, *h)).collect();
            self.rail(&pts, 1.1, self.o.rail);
        }
        // (a wide one has a handrail down its middle)
        if w > 3.4 {
            let pts: Vec<P> = edge.iter().map(|(s, h)| line.at(*s).at(0.0, *h)).collect();
            self.rail(&pts, 1.0, RAIL_LINES);
        }
    }

    /// what holds a stairs' rest up: columns under a block, by the bridge's design
    fn prop(&mut self, p: [f32; 2], d: [f32; 2], top: f32, w: f32) {
        let g = self.g.at(p[0], p[1]);
        if top - g < 0.5 { return; }
        if self.o.style == STEEL { self.bent(p[0], p[1], d, top, w); return; }
        self.c.g = g;
        let l = (w - 0.2).min(2.6);
        if top - g < 1.5 { self.c.block(p[0], p[1], d, 0.5, l, 0.5, l, g - 0.4, top, 3 << 14); return; }
        self.c.block(p[0], p[1], d, 0.95, l, 0.95, l, top - 0.7, top, 1 << 15);
        if self.o.style == GIRDER && l > 1.8 {
            for s in [-1.0f32, 1.0] { let o = s * (l * 0.5 - 0.35); self.c.column(p[0] - d[1] * o, p[1] + d[0] * o, 0.25, 0.25, g - 0.4, top - 0.7, 14); }
        } else {
            self.c.column(p[0], p[1], 0.42, 0.42, g - 0.4, top - 0.7, 18);
        }
    }

    /// A ramp down along a line from `s0` on it, at `h0`: 1.1 m of rest after every 10 m of slope, level round its
    /// corners. `fit`: the line's own length sets the slope (a ramp on the map), as steep as 1 in 8, and then it goes on
    /// past its end; else the slope is the one asked for.
    fn ramp(&mut self, mut line: Line, rw: f32, s0: f32, h0: f32, fit: bool) {
        let end = *line.p.last().unwrap();
        let corners: Vec<f32> = (1..line.p.len() - 1).filter(|k| line.sharp[*k]).map(|k| line.s[k]).collect();
        let drop = h0 - self.g.at(end[0], end[1]);
        let slope = if fit { (drop / ((line.len() - s0 - rw * corners.len() as f32).max(5.0) * 0.9 - 1.0)).clamp(0.03, 0.125) } else { self.o.slope };
        line.extend(40.0);
        let steel = self.steel;
        let kerb = 0.14;
        // its stations, and where it is held
        let mut st: Vec<(f32, f32)> = vec![(s0, h0)];
        let mut held: Vec<f32> = corners.clone();
        let (mut s, mut h, mut run) = (s0, h0, 0.0f32);
        let mut done = false;
        while !done && s < line.len() - 1.0 {
            // the next point of the line or edge of a corner's level, so that a station falls on it
            let mut stop = line.s.iter().copied().filter(|x| *x > s + 1e-3).fold(f32::INFINITY, f32::min);
            for c in &corners { for x in [c - rw * 0.5, c + rw * 0.5] { if x > s + 1e-3 { stop = stop.min(x); } } }
            let level = corners.iter().any(|c| s > c - rw * 0.5 - 2e-3 && s < c + rw * 0.5 - 2e-3);
            if level { s = stop; run = 0.0; st.push((s, h)); continue; }
            if run >= 9.99 {
                // (none just before a corner)
                let near = corners.iter().any(|c| c - rw * 0.5 > s && c - rw * 0.5 - s < 4.0);
                if !near {
                    let e = s + 1.1;
                    held.push(s + 0.55);
                    while s < e - 1e-3 { s = stop.min(e); st.push((s, h)); stop = line.s.iter().copied().filter(|x| *x > s + 1e-3).fold(f32::INFINITY, f32::min); }
                }
                run = 0.0;
                continue;
            }
            let e = (s + 1.25f32.min(10.0 - run)).min(stop);
            h -= (e - s) * slope;
            run += e - s;
            s = e;
            st.push((s, h));
            let p = line.at(s).p;
            if h <= self.g.at(p[0], p[1]) + 0.03 { done = true; }
        }
        held.sort_by(f32::total_cmp);
        let near = |s: f32| -> f32 {
            // 0 at what holds it, 1 halfway to the next (the deck holds its beginning)
            let lo = held.iter().copied().filter(|x| *x <= s).fold(s0, f32::max);
            let hi = held.iter().copied().filter(|x| *x >= s).fold(f32::INFINITY, f32::min);
            let half = if hi.is_finite() { (hi - lo) * 0.5 } else { 5.5 };
            ((s - lo).min(hi - s) / half.max(0.1)).clamp(0.0, 1.0)
        };
        let deep = |s: f32| 0.28 + 0.72 * (1.0 - near(s)).powi(2);
        // a length's two ends, each with the sides of the length itself where it meets a corner's level
        let n = st.len();
        for (k, q) in st.windows(2).enumerate() {
            let ((sa, ha), (sb, hb)) = (q[0], q[1]);
            let (fa, fb) = (line.at(sa), line.at(sb));
            let gm = self.g.at((fa.p[0] + fb.p[0]) * 0.5, (fa.p[1] + fb.p[1]) * 0.5);
            self.c.g = gm;
            let low = ha.max(hb) - 0.3 - gm < 1.1;
            let ends = if k + 2 == n { 1 << 14 } else { 3 << 14 };
            let r = rw * 0.5;
            if steel && !low {
                self.c.prism(&fa.ring(-r + 0.06, r - 0.06, (ha - 0.1, ha)), &fb.ring(-r + 0.06, r - 0.06, (hb - 0.1, hb)), 3 << 14 | 0b1011);
                let c = self.body(0.62);
                for o in [-r, r - 0.1] {
                    self.s.prism(&fa.ring(o + 0.035, o + 0.065, (ha - 0.34, ha + 0.1)), &fb.ring(o + 0.035, o + 0.065, (hb - 0.34, hb + 0.1)), 3 << 14, c);
                    for y in [-0.34f32, 0.07] { self.s.prism(&fa.ring(o - 0.02, o + 0.12, (ha + y, ha + y + 0.03)), &fb.ring(o - 0.02, o + 0.12, (hb + y, hb + y + 0.03)), 3 << 14, c); }
                }
                self.floor(fa.p, fb.p, rw, ha, hb);
                continue;
            }
            self.c.prism(&fa.ring(-r, r, (ha - 0.25, ha)), &fb.ring(-r, r, (hb - 0.25, hb)), ends);
            for o in [-r, r - 0.16] { self.c.prism(&fa.ring(o, o + 0.16, (ha, ha + kerb)), &fb.ring(o, o + 0.16, (hb, hb + kerb)), 1 | ends); }
            if low {
                self.c.prism(&fa.ring(-r + 0.04, r - 0.04, (gm - 0.4, ha - 0.25)), &fb.ring(-r + 0.04, r - 0.04, (gm - 0.4, hb - 0.25)), 0b101 | ends);
            } else {
                let (da, db) = (deep(sa), deep(sb));
                let b = (r - 0.45).min(0.8);
                self.c.prism(&fa.ring(-b, b, (ha - 0.2 - da, ha - 0.25)), &fb.ring(-b, b, (hb - 0.2 - db, hb - 0.25)), 1 << 2 | 3 << 14);
            }
        }
        // what holds it up
        for &x in &held {
            if x > s { continue; }
            let p = line.at(x).p;
            let top = st[st.iter().position(|q| q.0 >= x).unwrap_or(n - 1)].1;
            let gp = self.g.at(p[0], p[1]);
            if top - 0.3 - gp < 1.1 { continue; }
            if steel { self.bent(p[0], p[1], line.dir(x - 0.05), top - 0.34, rw); continue; }
            self.c.g = gp;
            let r = if self.o.style == SLIM { 0.36 } else { 0.45 };
            self.c.column(p[0], p[1], r, r, gp - 0.4, top - 1.1, 18);
        }
        for o in [-rw * 0.5 + 0.08, rw * 0.5 - 0.08] {
            let pts: Vec<P> = st.iter().map(|(x, h)| line.at(*x).at(o, h + kerb)).collect();
            self.rail(&pts, 1.0, self.o.rail);
        }
    }
}
