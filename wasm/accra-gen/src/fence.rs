//! The mesh fences (chain-link and welded, src/gen/wallStyles.ts FENCES), a line at a time, for the walls job
//! (src/gen/walls.ts). Until 19 Dec 2026 this was TypeScript there (chainLine, weldedLine and their helpers); moved here
//! with the barbed wire Kobina asked for that day ("let's add a flat barbed wire rows (as in shot, min 2, max 5) option,
//! and it's settings as well"), whose picture is a green chain-link fence with no rails, its mesh ending in twisted
//! points, and on each post a sleeve with a cranked arm that carries three strands.
//!
//! `Fence` is also the walls mesh every other type is built into (walls.rs, 19 Dec 2026: "all fence types btw"): its
//! buffers in the walls mesh's own layout: positions (three's axes), uvs, colours, aStyle, aWall, indices; the wire panels
//! (WIRE_STRIDE floats a vertex); the collision records (FENCE_REC); and the pieces all types are made of (a vertex, a
//! quad, a box, a turned upright, a wire panel). The ground and the cuts are the page's (walls.rs Ground).
use crate::walls::{jround, Ground};
use wasm_bindgen::prelude::*;

pub(crate) type P2 = [f64; 2];
pub(crate) type P3 = [f64; 3];
pub(crate) type Rgb = [u8; 3];

pub(crate) const CHAIN: f64 = 12.0;
pub(crate) const WELDED: f64 = 13.0;

// the chain-link fence (Kobina's picture of 10 Dec 2026): posts about `C_POST` apart, `C_POST_R` in radius, `C_END_R` at
// ends and corners; rails `C_RAIL` in radius, the second at `C_MID` of the height; the mesh from `C_FOOT` up (m)
const C_POST: f64 = 3.0;
const C_POST_R: f64 = 0.024;
const C_END_R: f64 = 0.032;
const C_RAIL: f64 = 0.017;
const C_MID: f64 = 0.47;
const C_FOOT: f64 = 0.04;
/// half the height of a diamond of the mesh (src/render/wireMesh.ts: 50 mm between wires), where its wires cross, and how
/// far past a crossing it ends with no rail over it: the twisted ends
const C_CROSS: f64 = 0.035_355_339_059_327_38;
const C_TWIST: f64 = 0.009;
// the welded mesh fence (his second picture)
const W_PANEL: f64 = 2.5;
const W_TIPS: f64 = 0.03;
const W_FOOT: f64 = 0.05;
const W_POST: f64 = 0.06;
const W_CLAMP: [f64; 3] = [0.075, 0.022, 0.05];
const W_CLAMP_EVERY: f64 = 0.45;
const W_BRICK: f64 = 0.215;
const W_COPING: f64 = 0.33;
const W_COPING_T: f64 = 0.06;
const W_PLATE: f64 = 0.13;
const PLINTH: [f64; 2] = [0.25, 1.2];
// the arms: the sleeve's foot and top over the mesh's top, the bend over the sleeve; the arm across (in the plane it leans
// in) at its foot and its tip, and along the fence; the first strand up the arm from the bend, the tip past the last (m)
const A_SLEEVE: [f64; 2] = [0.035, 0.115];
const A_BEND: f64 = 0.075;
const A_WIDE: [f64; 2] = [0.034, 0.026];
const A_THICK: f64 = 0.024;
const A_FIRST: f64 = 0.11;
const A_TIP: f64 = 0.035;
/// a strand stands this far off the arm's face, in its notch
const A_OFF: f64 = 0.004;

/// aWall's fourth byte (wallStyles.ts WALL_FINISH), and the wire kinds (WIRE)
pub(crate) const F_PAINT: u8 = 5;
const F_BRICK: u8 = 6;
const F_PRECAST: u8 = 7;
const K_CHAIN: f64 = 1.0;
const K_PANEL: f64 = 2.0;
/// a strand of barbed wire's kind starts here: its direction and its barbs' spacing are packed over it (strand())
const K_BARBED: f64 = 4.0;
/// a strand new and rusted through (sRGB)
const GALV: [f64; 3] = [158.0, 161.0, 160.0];
const RUST: [f64; 3] = [104.0, 60.0, 36.0];

/// a line's settings
#[derive(Default, Clone)]
pub(crate) struct Spec {
    pub mat: f64,
    pub h: f64,
    pub c: Rgb,
    pub wire: f64,
    pub cls: u8,
    pub seed: u8,
    pub hash: u8,
    pub fin_h: u8,
    pub typ: u8,
    /// for the buildings' M0 program: uv.x moved out of its windows' range, no aStyle nor aWall
    pub plain: bool,
    /// the wire panels are made (the posts and rails are either way)
    pub wires: bool,
    pub plinth: f64,
    pub rails: bool,
    pub gate: f64,
    pub gate_at: P2,
    /// rows of barbed wire (0 none), the arms' lean off the upright (radians, to the line's left positive), the rows'
    /// spacing up the arm, the barbs' along the wire, how rusted (0..1)
    pub rows: usize,
    pub lean: f64,
    pub gap: f64,
    pub every: f64,
    pub rust: f64,
}

struct Post {
    p: P2,
    t: P2,
    /// its line's left there, mitred at a corner (over the cosine of half the turn)
    m: P2,
    end: bool,
    /// the bay after it is the gate
    gate: bool,
}
/// a station of a run that follows the ground: x, y, its mitred left, the ground, metres along
type St = [f64; 6];

#[derive(Default)]
pub(crate) struct Fence {
    pub s: Spec,
    /// the line split into bays at most a panel long; which of its segments is the gate
    line: Vec<P2>,
    gates: Vec<bool>,
    closed: bool,
    cut: Vec<bool>,
    pub g: Ground,
    pub fin: u8,
    pub pos: Vec<f32>,
    pub uv: Vec<f32>,
    pub col: Vec<u8>,
    pub sty: Vec<u8>,
    pub wal: Vec<u8>,
    pub idx: Vec<u32>,
    pub wv: Vec<f32>,
    pub widx: Vec<u32>,
    pub fcol: Vec<f32>,
}

fn sub(a: P2, b: P2) -> P2 {
    [a[0] - b[0], a[1] - b[1]]
}
fn len(a: P2) -> f64 {
    a[0].hypot(a[1])
}

impl Fence {
    /// everything made dropped, its room kept
    pub fn clear(&mut self) {
        for v in [&mut self.pos, &mut self.uv, &mut self.wv, &mut self.fcol] { v.clear(); }
        for v in [&mut self.col, &mut self.sty, &mut self.wal] { v.clear(); }
        self.idx.clear();
        self.widx.clear();
        self.fin = 0;
    }

    /// a mesh fence along px, its settings in `s`, without the bays the page cuts out, added to the mesh
    pub fn fence(&mut self, px: &[P2]) {
        self.closed = px.len() > 3 && len(sub(px[0], px[px.len() - 1])) < 0.02;
        let every = if self.s.mat == WELDED { W_PANEL } else { C_POST };
        self.line = vec![px[0]];
        self.gates.clear();
        // (the gate's opening: between two points of its own on the segment it stands on)
        let gate = if self.s.gate > 0.0 && self.s.mat == CHAIN { self.gate_on(px) } else { None };
        let bays = |line: &mut Vec<P2>, gates: &mut Vec<bool>, a: P2, b: P2| {
            let m = (len(sub(b, a)) / every - 0.05).ceil().max(1.0) as usize;
            for i in 1..=m {
                let f = i as f64 / m as f64;
                line.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
                gates.push(false);
            }
        };
        for s in 0..px.len() - 1 {
            match gate {
                Some((k, g0, g1)) if k == s => {
                    if len(sub(g0, px[s])) > 0.05 { bays(&mut self.line, &mut self.gates, px[s], g0); }
                    self.line.push(g1);
                    self.gates.push(true);
                    if len(sub(px[s + 1], g1)) > 0.05 { bays(&mut self.line, &mut self.gates, g1, px[s + 1]); }
                }
                _ => bays(&mut self.line, &mut self.gates, px[s], px[s + 1]),
            }
        }
        self.cut.clear();
        for w in self.line.windows(2) { self.cut.push(self.g.cut((w[0][0] + w[1][0]) / 2.0, (w[0][1] + w[1][1]) / 2.0)); }
        for (line, gates, closed) in self.runs() {
            if self.s.mat == WELDED { self.welded(&line, &gates, closed); } else { self.chain(&line, &gates, closed); }
        }
        self.fin = 0;
    }
}

/// the point `d` m along a line (x, y in turn): a gate's middle
#[wasm_bindgen]
pub fn point_along(pts: &[f64], d: f64) -> Vec<f64> {
    let n = pts.len() / 2;
    let mut left = d.max(0.0);
    for s in 0..n - 1 {
        let (a, b) = ([pts[s * 2], pts[s * 2 + 1]], [pts[s * 2 + 2], pts[s * 2 + 3]]);
        let l = len(sub(b, a));
        if l > 1e-6 && (left <= l || s + 2 == n) {
            let f = (left / l).min(1.0);
            return vec![a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        }
        left -= l;
    }
    vec![pts[0], pts[1]]
}

impl Fence {
    /// the segment the gate's middle is on (within 0.3 m), and the two ends of its opening
    fn gate_on(&self, px: &[P2]) -> Option<(usize, P2, P2)> {
        let (q, mut best, mut bd) = (self.s.gate_at, None, 0.3);
        for s in 0..px.len() - 1 {
            let (a, e) = (px[s], sub(px[s + 1], px[s]));
            let l = len(e);
            // (a hand's breadth of fence at each side at least, or the corner's post is the gate's)
            if l < self.s.gate { continue; }
            let at = ((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1]) / l;
            if at < -0.3 || at > l + 0.3 { continue; }
            let d = ((q[0] - a[0]) * e[1] - (q[1] - a[1]) * e[0]).abs() / l;
            if d >= bd { continue; }
            let m = accra_ground::small::clamp(at, self.s.gate / 2.0, l - self.s.gate / 2.0);
            let p = |u: f64| [a[0] + e[0] * u / l, a[1] + e[1] * u / l];
            bd = d;
            best = Some((s, p(m - self.s.gate / 2.0), p(m + self.s.gate / 2.0)));
        }
        best
    }

    /// the line's runs between the bays cut out
    fn runs(&self) -> Vec<(Vec<P2>, Vec<bool>, bool)> {
        if !self.cut.contains(&true) { return vec![(self.line.clone(), self.gates.clone(), self.closed)]; }
        let mut out = vec![];
        let (mut r, mut g) = (vec![self.line[0]], vec![]);
        for s in 0..self.line.len() - 1 {
            if self.cut[s] {
                if r.len() > 1 { out.push((std::mem::take(&mut r), std::mem::take(&mut g), false)); }
                r = vec![self.line[s + 1]];
                g = vec![];
                continue;
            }
            r.push(self.line[s + 1]);
            g.push(self.gates[s]);
        }
        if r.len() > 1 { out.push((r, g, false)); }
        out
    }

    // ---------------------------------------------------------------- the walls mesh's pieces
    pub fn vert(&mut self, x: f64, y: f64, z: f64, u: f64, v: f64, c: Rgb) -> u32 {
        self.pos.extend([x as f32, y as f32, z as f32]);
        self.col.extend(c);
        if self.s.plain { self.uv.extend([(u + 10000.0) as f32, v as f32]); } else {
            self.uv.extend([u as f32, v as f32]);
            self.sty.extend([self.s.cls, self.s.typ, 1, self.s.seed]);
            self.wal.extend([self.s.fin_h, 0, self.s.hash, self.fin]);
        }
        (self.pos.len() / 3 - 1) as u32
    }
    /// quad a-b-c-d, wound so its normal faces `out` (three's axes)
    pub fn quad(&mut self, q: [u32; 4], out: P3) {
        let p = |i: u32, k: usize| self.pos[i as usize * 3 + k] as f64;
        let e = |i: u32| [p(i, 0) - p(q[0], 0), p(i, 1) - p(q[0], 1), p(i, 2) - p(q[0], 2)];
        let (a, b) = (e(q[1]), e(q[2]));
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let [w, x, y, z] = q;
        if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0.0 { self.idx.extend([w, x, y, w, y, z]); } else { self.idx.extend([w, y, x, w, z, y]); }
    }
    /// an upright box on (c), along t, `la` by `wa`, from h0 to h1 over g: its sides and its top
    #[allow(clippy::too_many_arguments)]
    pub fn cuboid(&mut self, p: P2, t: P2, la: f64, wa: f64, g: f64, h0: f64, h1: f64, c: Rgb) {
        let n = [-t[1], t[0]];
        let (yb, yt) = (g + h0, g + h1);
        let corner = |f: &mut Fence, sa: f64, sb: f64, y: f64, v: f64| f.vert(p[0] + t[0] * sa * la / 2.0 + n[0] * sb * wa / 2.0, y, -(p[1] + t[1] * sa * la / 2.0 + n[1] * sb * wa / 2.0), 0.0, v, c);
        for (a, b, a2, b2, o) in [(-1.0, 1.0, 1.0, 1.0, [n[0], 0.0, -n[1]]), (1.0, 1.0, 1.0, -1.0, [t[0], 0.0, -t[1]]), (1.0, -1.0, -1.0, -1.0, [-n[0], 0.0, n[1]]), (-1.0, -1.0, -1.0, 1.0, [-t[0], 0.0, t[1]])] {
            let q = [corner(self, a, b, yb, h0), corner(self, a2, b2, yb, h0), corner(self, a2, b2, yt, h1), corner(self, a, b, yt, h1)];
            self.quad(q, o);
        }
        let q = [corner(self, -1.0, -1.0, yt, h1), corner(self, 1.0, -1.0, yt, h1), corner(self, 1.0, 1.0, yt, h1), corner(self, -1.0, 1.0, yt, h1)];
        self.quad(q, [0.0, 1.0, 0.0]);
    }
    /// a turned upright: rings of (height over its foot, radius), six sides; twelve on a fence with arms, whose posts stand
    /// against the sky
    pub fn lathe(&mut self, p: P2, g: f64, h0: f64, rings: &[[f64; 2]], c: Rgb) {
        let n: u32 = if self.s.rows > 0 { 12 } else { 6 };
        let tau = std::f64::consts::PI * 2.0;
        let first = (self.pos.len() / 3) as u32;
        for [h, r] in rings {
            for k in 0..n {
                let a = (k as f64 / n as f64) * tau;
                self.vert(p[0] + a.cos() * r, g + h0 + h, -(p[1] + a.sin() * r), 0.0, h0 + h, c);
            }
        }
        for i in 0..rings.len() as u32 - 1 {
            for k in 0..n {
                let (k1, am) = ((k + 1) % n, ((k as f64 + 0.5) / n as f64) * tau);
                self.quad([first + i * n + k, first + i * n + k1, first + (i + 1) * n + k1, first + (i + 1) * n + k], [am.cos(), 0.0, -am.sin()]);
            }
        }
    }
    /// a round bar, six sides, from a to b (x, y, height)
    fn tube(&mut self, a: P3, b: P3, r: f64, c: Rgb) {
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let (l, hl) = ((d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt(), d[0].hypot(d[1]));
        if l < 0.01 || hl < 1e-6 { return; }
        let (n1, t) = ([-d[1] / hl, d[0] / hl], d.map(|x| x / l));
        let n2 = [-t[2] * n1[1], t[2] * n1[0], t[0] * n1[1] - t[1] * n1[0]];
        const S: u32 = 6;
        let tau = std::f64::consts::PI * 2.0;
        let f = (self.pos.len() / 3) as u32;
        for (p, u) in [(a, 0.0), (b, l)] {
            for k in 0..S {
                let w = (k as f64 / S as f64) * tau;
                let (cs, sn) = (w.cos(), w.sin());
                self.vert(p[0] + (cs * n1[0] + sn * n2[0]) * r, p[2] + sn * n2[2] * r, -(p[1] + (cs * n1[1] + sn * n2[1]) * r), u, w * r, c);
            }
        }
        for k in 0..S {
            let (k1, w) = ((k + 1) % S, ((k as f64 + 0.5) / S as f64) * tau);
            let (cs, sn) = (w.cos(), w.sin());
            self.quad([f + k, f + S + k, f + S + k1, f + k1], [cs * n1[0] + sn * n2[0], sn * n2[2], -(cs * n1[1] + sn * n2[1])]);
        }
    }
    /// a straight-sided run along stations, `w` either side of its line, from h0 to h1 over the ground at each
    fn strip(&mut self, st: &[St], w: f64, h0: f64, h1: f64, c: Rgb, top: bool) {
        if st.len() < 2 { return; }
        for sd in [1.0, -1.0] {
            let mut p: Option<(u32, u32)> = None;
            for &[x, y, mx, my, g, u] in st {
                let (xx, yy) = (x + mx * w * sd, y + my * w * sd);
                let a = self.vert(xx, g + h0, -yy, u, h0, c);
                let b = self.vert(xx, g + h1, -yy, u, h1, c);
                if let Some((pa, pb)) = p { self.quad([pa, a, b, pb], [mx * sd, 0.0, -my * sd]); }
                p = Some((a, b));
            }
        }
        if top {
            let mut p: Option<(u32, u32)> = None;
            for &[x, y, mx, my, g, u] in st {
                let l = self.vert(x + mx * w, g + h1, -(y + my * w), u, w, c);
                let r = self.vert(x - mx * w, g + h1, -(y - my * w), u, -w, c);
                if let Some((pl, pr)) = p { self.quad([pl, l, r, pr], [0.0, 1.0, 0.0]); }
                p = Some((l, r));
            }
        }
        let n = st.len();
        for (s, t) in [(st[0], [st[0][0] - st[1][0], st[0][1] - st[1][1]]), (st[n - 1], [st[n - 1][0] - st[n - 2][0], st[n - 1][1] - st[n - 2][1]])] {
            let v = |f: &mut Fence, sd: f64, h: f64| f.vert(s[0] + s[2] * w * sd, s[4] + h, -(s[1] + s[3] * w * sd), sd * w, h, c);
            let q = [v(self, 1.0, h0), v(self, -1.0, h0), v(self, -1.0, h1), v(self, 1.0, h1)];
            self.quad(q, [t[0], 0.0, -t[1]]);
        }
    }
    /// a wire panel from a to b (x, y, foot), `h` high, its uv along from u0 to u1 and up from v0 to v1
    #[allow(clippy::too_many_arguments)]
    fn panel(&mut self, a: P3, b: P3, h: f64, u0: f64, u1: f64, v0: f64, v1: f64, kind: f64) {
        if !self.s.wires { return; }
        for (p, dh, u, v) in [(a, 0.0, u0, v0), (b, 0.0, u1, v0), (b, h, u1, v1), (a, h, u0, v1)] {
            self.wv.extend([p[0], p[2] + dh, -p[1], u, v, kind, self.s.wire].map(|x| x as f32));
        }
        self.wire_quad();
    }
    pub fn wire_quad(&mut self) {
        let k = (self.wv.len() / 7) as u32 - 4;
        self.widx.extend([k, k + 1, k + 2, k, k + 2, k + 3]);
    }
    /// a strand of barbed wire from a to b (x, y, height): a ribbon the shader turns to the camera
    /// (src/render/wireMesh.ts). Its four corners lie on the wire; their v says which side of it each goes to. The wire's
    /// direction (its heading over half a turn in 1024 steps, its slope in 64 from -45 to 45 degrees) and its barbs'
    /// spacing (5 mm steps) are packed into its kind
    fn strand(&mut self, a: P3, b: P3, u0: f64, u1: f64) {
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        if !self.s.wires || l < 0.02 { return; }
        let s = if -d[1] < 0.0 { -1.0 } else { 1.0 };
        let az = (-d[1] * s).atan2(d[0] * s) / std::f64::consts::PI;
        let slope = (d[2] * s / l).clamp(-0.7, 0.7).asin() / std::f64::consts::FRAC_PI_2 + 0.5;
        let kind = K_BARBED + (az * 1024.0).floor().clamp(0.0, 1023.0) + (slope * 64.0).floor().clamp(0.0, 63.0) * 1024.0 + jround(self.s.every / 0.005).clamp(1.0, 63.0) * 65536.0;
        let k = self.s.rust.clamp(0.0, 1.0);
        let c = [0, 1, 2].map(|i| jround(GALV[i] + (RUST[i] - GALV[i]) * k));
        for (p, u, v) in [(a, u0, -1.0), (b, u1, -1.0), (b, u1, 1.0), (a, u0, 1.0)] {
            self.wv.extend([p[0], p[2], -p[1], u, v, kind, c[0] * 65536.0 + c[1] * 256.0 + c[2]].map(|x| x as f32));
        }
        self.wire_quad();
    }

    // ---------------------------------------------------------------- where things stand
    /// a line's stations: each point, mitred at a corner, and every `every` m between
    fn stations(&mut self, px: &[P2], every: f64) -> Vec<St> {
        let mut q: Vec<P2> = vec![];
        for p in px { if q.is_empty() || len(sub(*p, q[q.len() - 1])) > 0.01 { q.push(*p); } }
        let (n, mut out, mut u) = (q.len(), vec![], 0.0);
        if n < 2 { return out; }
        for k in 0..n {
            let (l1, l2) = (if k > 0 { len(sub(q[k], q[k - 1])) } else { 0.0 }, if k + 1 < n { len(sub(q[k + 1], q[k])) } else { 0.0 });
            let t1 = if k > 0 { sub(q[k], q[k - 1]).map(|v| v / l1) } else { sub(q[k + 1], q[k]).map(|v| v / l2) };
            let t2 = if k + 1 < n { sub(q[k + 1], q[k]).map(|v| v / l2) } else { t1 };
            let m = mitre(t1, t2);
            let g = self.g.at(q[k][0], q[k][1]);
            out.push([q[k][0], q[k][1], m[0], m[1], g, u]);
            if k + 1 < n {
                let m = (l2 / every).ceil().max(1.0) as usize;
                for i in 1..m {
                    let f = i as f64 / m as f64;
                    let (x, y) = (q[k][0] + (q[k + 1][0] - q[k][0]) * f, q[k][1] + (q[k + 1][1] - q[k][1]) * f);
                    let g = self.g.at(x, y);
                    out.push([x, y, -t2[1], t2[0], g, u + l2 * f]);
                }
                u += l2;
            }
        }
        out
    }
    /// where posts stand: each point of the line (an end or a corner the heavier), and evenly between at about `every` m.
    /// A closed line's last is its first
    fn posts(&self, px: &[P2], gates: &[bool], every: f64, closed: bool) -> Vec<Post> {
        let (mut out, n): (Vec<Post>, usize) = (vec![], px.len());
        for s in 0..n - 1 {
            let e = sub(px[s + 1], px[s]);
            let l = len(e);
            if l < 0.02 { continue; }
            let t = e.map(|v| v / l);
            let k = if gates[s] { 1 } else { jround(l / every).max(1.0) as usize };
            if gates[s] { if let Some(p) = out.last_mut() { p.gate = true; p.end = true; } }
            for i in (if out.is_empty() { 0 } else { 1 })..=k {
                let last = i == k;
                let nx = if last && s + 2 < n { sub(px[s + 2], px[s + 1]) } else { [0.0; 2] };
                let nl = len(nx);
                let turn = last && nl > 0.02 && (t[0] * nx[0] + t[1] * nx[1]) / nl < 0.985;
                let m = if last && nl > 0.02 { mitre(t, nx.map(|v| v / nl)) } else { [-t[1], t[0]] };
                let f = i as f64 / k as f64;
                out.push(Post { p: [px[s][0] + e[0] * f, px[s][1] + e[1] * f], t, m, end: (s == 0 && i == 0) || (last && s + 2 >= n) || turn || (last && gates[s]), gate: i == 0 && gates[s] });
            }
        }
        if closed && out.len() > 2 {
            let m = mitre(out[out.len() - 1].t, out[0].t);
            let z = out.len() - 1;
            (out[0].m, out[z].m) = (m, m);
        }
        out
    }

    // ---------------------------------------------------------------- the fences
    /// the chain-link fence: round posts at its ends and corners (heavier) and every 3 m or so between, each capped; a top
    /// rail and a mid rail post to post (`rails`; without, as on his picture of 19 Dec 2026, the mesh ends in its twisted
    /// points); the mesh a panel a bay, so it follows the ground post to post; a gate in one bay; arms and barbed wire
    fn chain(&mut self, px: &[P2], gates: &[bool], closed: bool) {
        let (h, c) = (self.s.h.clamp(0.9, 4.0), self.s.c);
        self.fin = F_PAINT;
        let (top, mid) = (h - C_RAIL, h * C_MID);
        let posts = self.posts(px, gates, C_POST, closed);
        let mut u = 0.0;
        for w in posts.windows(2) {
            let (a, b) = (&w[0], &w[1]);
            let (ga, gb, l) = (self.g.at(a.p[0], a.p[1]), self.g.at(b.p[0], b.p[1]), len(sub(b.p, a.p)));
            if a.gate {
                self.gate(a.p, b.p, ga, gb, h, u);
            } else {
                if self.s.rails {
                    self.tube([a.p[0], a.p[1], ga + top], [b.p[0], b.p[1], gb + top], C_RAIL, c);
                    self.tube([a.p[0], a.p[1], ga + mid], [b.p[0], b.p[1], gb + mid], C_RAIL, c);
                }
                let ph = if self.s.rails { top } else { h } - C_FOOT;
                // (with no rail, the top just past a row of crossings)
                let v0 = if self.s.rails { 0.0 } else { (ph / C_CROSS).floor() * C_CROSS + C_TWIST - ph };
                self.panel([a.p[0], a.p[1], ga + C_FOOT], [b.p[0], b.p[1], gb + C_FOOT], ph, u, u + l, v0, v0 + ph, K_CHAIN);
            }
            self.fcol.extend([a.p[0], a.p[1], ga, b.p[0], b.p[1], gb, h, CHAIN].map(|x| x as f32));
            u += l;
        }
        let (z, arms) = (posts.len() - closed as usize, self.s.rows > 0);
        for p in &posts[..z] {
            let (r, g) = (if p.end { C_END_R } else { C_POST_R }, self.g.at(p.p[0], p.p[1]));
            if arms {
                // (up into its arm's sleeve)
                self.lathe(p.p, g, -0.15, &[[0.0, r], [h + 0.15 + A_SLEEVE[0] + 0.01, r]], c);
            } else {
                let t = h + 0.17;
                self.lathe(p.p, g, -0.15, &[[0.0, r], [t, r], [t + 0.004, r * 1.25], [t + 0.03, r * 1.15], [t + 0.045, 0.003]], c);
            }
        }
        if arms { self.barbed(&posts, closed, h, C_END_R, false); }
    }

    /// a gate of one leaf, or two where it is wide: a frame of rail with a bar across its middle, the mesh in it, a lock
    fn gate(&mut self, a: P2, b: P2, ga: f64, gb: f64, h: f64, u0: f64) {
        let (c, l) = (self.s.c, len(sub(b, a)));
        let t = sub(b, a).map(|v| v / l);
        let at = |u: f64, z: f64| [a[0] + t[0] * u, a[1] + t[1] * u, ga + (gb - ga) * u / l + z];
        let (lo, hi, r) = (0.09, h - 0.03, 0.019);
        let side = C_END_R + 0.03;
        let leaves: &[(f64, f64)] = if l > 1.9 { &[(0.0, 0.5), (0.5, 1.0)] } else { &[(0.0, 1.0)] };
        for &(f0, f1) in leaves {
            let (s0, s1) = (if f0 == 0.0 { side } else { l * f0 + 0.022 }, if f1 == 1.0 { l - side } else { l * f1 - 0.022 });
            for z in [lo, (lo + hi) / 2.0, hi] { self.tube(at(s0, z), at(s1, z), if z > lo && z < hi { r * 0.8 } else { r }, c); }
            for s in [s0, s1] {
                let p = at(s, 0.0);
                self.lathe([p[0], p[1]], p[2], lo - r, &[[0.0, r], [hi - lo + 2.0 * r, r]], c);
            }
            self.panel(at(s0, lo), at(s1, lo), hi - lo, u0 + s0, u0 + s1, 0.0, hi - lo, K_CHAIN);
            // (hinges on its post, two)
            let (hs, k) = if f0 == 0.0 { (s0, -1.0) } else { (s1, 1.0) };
            for z in [lo + 0.25, hi - 0.25] {
                let p = at(hs + k * (side - r) * 0.5, z - 0.03);
                self.cuboid([p[0], p[1]], t, side, 0.03, p[2], 0.0, 0.06, c);
            }
        }
        // (the lock's box, where the leaves meet or at the far post)
        let p = at(if leaves.len() > 1 { l / 2.0 } else { l - side - 0.02 }, h * 0.45);
        self.cuboid([p[0], p[1]], t, 0.11, 0.05, p[2], 0.0, 0.13, [c[0] / 2, c[1] / 2, c[2] / 2]);
    }

    /// the welded mesh fence: twin-wire panels a bay each on the posts' left face, square posts with black clamps; on a low
    /// brick wall under a precast coping where `plinth` says; arms and barbed wire over the panels
    fn welded(&mut self, px: &[P2], gates: &[bool], closed: bool) {
        const BLACK: Rgb = [3, 3, 3];
        const BRICK: Rgb = [84, 20, 11];
        const COPING: Rgb = [116, 113, 102];
        let c = self.s.c;
        let p = if self.s.plinth > 0.05 { self.s.plinth.clamp(PLINTH[0], PLINTH[1]) } else { 0.0 };
        let base = if p > 0.0 { p + W_COPING_T } else { 0.0 };
        let foot = base + W_FOOT;
        let rows = jround((self.s.h.clamp(0.6, 4.0) - foot - 2.0 * W_TIPS) / 0.2).max(2.0);
        let ph = rows * 0.2 + 2.0 * W_TIPS;
        if p > 0.0 {
            let st = self.stations(px, 2.0);
            self.fin = F_BRICK;
            self.strip(&st, W_BRICK / 2.0, -0.12, p, BRICK, false);
            self.fin = F_PRECAST;
            self.strip(&st, W_COPING / 2.0, p, base, COPING, true);
        }
        self.fin = F_PAINT;
        let (posts, off) = (self.posts(px, gates, W_PANEL, closed), W_POST / 2.0 + 0.004);
        let mut u = 0.0;
        for w in posts.windows(2) {
            let (a, b) = (&w[0], &w[1]);
            let (ga, gb, l) = (self.g.at(a.p[0], a.p[1]), self.g.at(b.p[0], b.p[1]), len(sub(b.p, a.p)));
            let n = [-a.t[1] * off, a.t[0] * off];
            self.panel([a.p[0] + n[0], a.p[1] + n[1], ga + foot], [b.p[0] + n[0], b.p[1] + n[1], gb + foot], ph, u, u + l, -W_TIPS, rows * 0.2 + W_TIPS, K_PANEL);
            self.fcol.extend([a.p[0], a.p[1], ga + base, b.p[0], b.p[1], gb + base, W_FOOT + ph, WELDED].map(|x| x as f32));
            u += l;
        }
        let clamps = jround(ph / W_CLAMP_EVERY).max(2.0);
        for q in &posts[..posts.len() - closed as usize] {
            let g = self.g.at(q.p[0], q.p[1]);
            let k = W_POST / 2.0 + W_CLAMP[1] / 2.0;
            self.cuboid(q.p, q.t, W_POST, W_POST, g, if p > 0.0 { base - 0.01 } else { -0.3 }, foot + ph + 0.02, c);
            if p > 0.0 { self.cuboid(q.p, q.t, W_PLATE, W_PLATE, g, base, base + 0.008, c); }
            for j in 0..clamps as usize {
                let hc = foot + W_TIPS + (rows * 0.2) * (j as f64 + 0.5) / clamps;
                self.cuboid([q.p[0] - q.t[1] * k, q.p[1] + q.t[0] * k], q.t, W_CLAMP[0], W_CLAMP[1], g, hc - W_CLAMP[2] / 2.0, hc + W_CLAMP[2] / 2.0, BLACK);
            }
        }
        if self.s.rows > 0 { self.barbed(&posts, closed, foot + ph, W_POST / 2.0, true); }
    }

    /// on every post a sleeve and a cranked arm, two straps round an open eye at its bend, a hook for each strand; the
    /// strands from arm to arm. `top` the mesh's top over the ground, `r` the posts' half width, `square` posts
    fn barbed(&mut self, posts: &[Post], closed: bool, top: f64, r: f64, square: bool) {
        let (c, rows, lean) = (self.s.c, self.s.rows.clamp(2, 5), self.s.lean);
        let (sn, cs) = (lean.sin(), lean.cos());
        // (which way it leans: the strands are on that face; upright, on the line's left)
        let side = if lean < 0.0 { -1.0 } else { 1.0 };
        let gap = self.s.gap.clamp(0.06, 0.4);
        let (bend, long) = (top + A_SLEEVE[1] + A_BEND, A_FIRST + gap * (rows - 1) as f64 + A_TIP);
        // a place in an arm's plane: out of its line (to the left), over the ground
        let face = |s: f64, off: f64| {
            let w = (A_WIDE[0] + (A_WIDE[1] - A_WIDE[0]) * s / long) / 2.0 + off;
            [sn * s + side * cs * w, bend + cs * s - side * sn * w]
        };
        let z = posts.len() - closed as usize;
        for p in &posts[..z] {
            let g = self.g.at(p.p[0], p.p[1]);
            let rs = (if p.end || square { r } else { C_POST_R }) + 0.005;
            if square {
                self.cuboid(p.p, p.t, 2.0 * rs, 2.0 * rs, g, top - 0.03, top + A_SLEEVE[1], c);
            } else {
                self.lathe(p.p, g, top + A_SLEEVE[0], &[[0.0, rs - 0.005], [0.002, rs], [A_SLEEVE[1] - A_SLEEVE[0] - 0.004, rs], [A_SLEEVE[1] - A_SLEEVE[0], rs - 0.006], [A_SLEEVE[1] - A_SLEEVE[0] + 0.001, 0.002]], c);
            }
            // (the arm's own line along the fence, square to its mitre)
            let ml = len(p.m);
            let t = [p.m[1] / ml, -p.m[0] / ml];
            // (the two straps: from the sleeve's edges up and over to the arm's foot)
            for e in [side, -side] {
                let f = [sn * 0.02 + e * cs * A_WIDE[0] / 2.0, bend + cs * 0.02 - e * sn * A_WIDE[0] / 2.0];
                let s0 = [e * (rs - 0.007), top + A_SLEEVE[1] - 0.004];
                let m = [e * (rs - 0.002), top + A_SLEEVE[1] + A_BEND * 0.55];
                self.bar(p, t, g, s0, m, 0.007, 0.007, A_THICK * 0.95, false, c);
                self.bar(p, t, g, m, f, 0.007, 0.007, A_THICK * 0.95, false, c);
            }
            let (a, b) = ([sn * 0.014, bend + cs * 0.014], [sn * long, bend + cs * long]);
            self.arm(p, t, g, a, b, c);
            for k in 0..rows {
                let s = A_FIRST + gap * k as f64;
                self.bar(p, t, g, face(s + 0.022, 0.003), face(s + 0.006, 0.008), 0.006, 0.003, A_THICK * 0.5, true, c);
            }
        }
        // the strands
        for k in 0..rows {
            let [o, h] = face(A_FIRST + gap * k as f64, A_OFF);
            let mut u = k as f64 * 0.37;
            for w in posts.windows(2) {
                let [a, b] = [&w[0], &w[1]].map(|p| {
                    let g = self.g.at(p.p[0], p.p[1]);
                    [p.p[0] + p.m[0] * o, p.p[1] + p.m[1] * o, g + h]
                });
                let l = len([b[0] - a[0], b[1] - a[1]]);
                self.strand(a, b, u, u + l);
                u += l;
            }
        }
    }

    /// the arm's tube in its plane from a to b: round, pressed flatter along the fence than out of it, ten sides and its end
    fn arm(&mut self, p: &Post, t: P2, g: f64, a: P2, b: P2, c: Rgb) {
        const S: u32 = 10;
        let (d, ml) = (sub(b, a), len(p.m));
        let l = len(d);
        let (n, m, f) = ([d[1] / l, -d[0] / l], p.m.map(|x| x / ml), (self.pos.len() / 3) as u32);
        let at = |k: f64| (k / S as f64 * std::f64::consts::PI * 2.0).sin_cos();
        for (q, w) in [(a, A_WIDE[0]), (b, A_WIDE[1])] {
            for k in 0..S {
                let (sn, cs) = at(k as f64);
                let (o, h, th) = (q[0] + n[0] * w * cs / 2.0, q[1] + n[1] * w * cs / 2.0, A_THICK * sn / 2.0);
                self.vert(p.p[0] + p.m[0] * o + t[0] * th, g + h, -(p.p[1] + p.m[1] * o + t[1] * th), 0.0, h, c);
            }
        }
        for k in 0..S {
            let (k1, (sn, cs)) = ((k + 1) % S, at(k as f64 + 0.5));
            self.quad([f + k, f + k1, f + S + k1, f + S + k], [m[0] * n[0] * cs + t[0] * sn, n[1] * cs, -(m[1] * n[0] * cs + t[1] * sn)]);
        }
        for k in [1, 3, 5, 7] { self.quad([f + S, f + S + k, f + S + k + 1, f + S + k + 2], [m[0] * d[0] / l, d[1] / l, -m[1] * d[0] / l]); }
    }

    /// a flat bar in an arm's plane from a to b (out of the line, over the ground g), `w0` to `w1` across in that plane and
    /// `th` along `t`: its four sides, and its end where `cap`
    #[allow(clippy::too_many_arguments)]
    fn bar(&mut self, p: &Post, t: P2, g: f64, a: P2, b: P2, w0: f64, w1: f64, th: f64, cap: bool, c: Rgb) {
        let d = sub(b, a);
        let l = len(d);
        if l < 1e-4 { return; }
        // (across it in its plane; and the plane's own out-of-line direction as it stands in the world)
        let n = [d[1] / l, -d[0] / l];
        let v = |f: &mut Fence, q: P2, w: f64, sn: f64, st: f64| {
            let (o, h) = (q[0] + n[0] * w * sn / 2.0, q[1] + n[1] * w * sn / 2.0);
            f.vert(p.p[0] + p.m[0] * o + t[0] * th * st / 2.0, g + h, -(p.p[1] + p.m[1] * o + t[1] * th * st / 2.0), 0.0, h, c)
        };
        let ml = len(p.m);
        let m = p.m.map(|x| x / ml);
        for (s0, t0, s1, t1) in [(1.0, -1.0, 1.0, 1.0), (1.0, 1.0, -1.0, 1.0), (-1.0, 1.0, -1.0, -1.0), (-1.0, -1.0, 1.0, -1.0)] {
            let q = [v(self, a, w0, s0, t0), v(self, a, w0, s1, t1), v(self, b, w1, s1, t1), v(self, b, w1, s0, t0)];
            let (fs, ft) = ((s0 + s1) / 2.0, (t0 + t1) / 2.0);
            self.quad(q, [m[0] * n[0] * fs + t[0] * ft, n[1] * fs, -(m[1] * n[0] * fs + t[1] * ft)]);
        }
        if cap {
            let q = [v(self, b, w1, 1.0, -1.0), v(self, b, w1, 1.0, 1.0), v(self, b, w1, -1.0, 1.0), v(self, b, w1, -1.0, -1.0)];
            self.quad(q, [m[0] * d[0] / l, d[1] / l, -m[1] * d[0] / l]);
        }
    }
}

/// the left of a line that turns from t1 to t2, over the cosine of half the turn
fn mitre(t1: P2, t2: P2) -> P2 {
    let mut m = [-(t1[1] + t2[1]), t1[0] + t2[0]];
    let l = len(m);
    let l = if l == 0.0 { 1.0 } else { l };
    m = m.map(|v| v / l);
    let c = (m[0] * -t1[1] + m[1] * t1[0]).max(0.35);
    m.map(|v| v / c)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spec(mat: f64, rows: f64, gate: f64) -> Vec<f64> {
        vec![mat, 2.2, 4.0, 29.0, 12.0, 0.0, 1.0, 2.0, 3.0, 0.0, 4.0, 0.0, 1.0, 0.0, 0.0, gate, 3.0, 0.0, rows, 0.5, 0.15, 0.1, 0.2]
    }
    fn made(pts: &[f64], o: &[f64], g: fn(f64, f64) -> f64) -> Fence {
        let mut f = Fence::default();
        let b = |k: usize| o[k] as u8;
        f.s = Spec {
            mat: o[0], h: o[1], c: [b(2), b(3), b(4)], wire: o[5], cls: b(6), seed: b(7), hash: b(8), fin_h: b(9), typ: b(10), plain: o[11] > 0.0, wires: o[12] > 0.0,
            plinth: o[13], rails: o[14] > 0.0, gate: o[15], gate_at: [o[16], o[17]], rows: o[18] as usize, lean: o[19], gap: o[20], every: o[21], rust: o[22],
        };
        f.g = Ground::test(g);
        f.fence(&pts.chunks_exact(2).map(|p| [p[0], p[1]]).collect::<Vec<_>>());
        f
    }
    const SQUARE: [f64; 10] = [0.0, 0.0, 6.0, 0.0, 6.0, 6.0, 0.0, 6.0, 0.0, 0.0];

    #[test]
    fn a_closed_fence_has_one_post_where_it_closes_and_its_strands_meet_at_the_corners() {
        let f = made(&SQUARE, &spec(CHAIN, 3.0, 0.0), |_, _| 10.0);
        // eight bays: a panel each, and three strands each
        assert_eq!(f.fcol.len(), 8 * 8);
        assert_eq!(f.widx.len() / 6, 8 + 8 * 3);
        for r in 0..3 {
            let s = &f.wv[(8 + r * 8) * 28..(8 + (r + 1) * 8) * 28];
            for k in 0..8 {
                let (b, a) = (&s[k * 28 + 7..], &s[(k + 1) % 8 * 28..]);
                assert!((0..3).all(|i| (a[i] - b[i]).abs() < 1e-4), "row {r} bay {k}");
            }
        }
    }

    #[test]
    fn the_gate_takes_a_bay_of_its_own_and_every_index_is_in_range() {
        let f = made(&SQUARE, &spec(CHAIN, 2.0, 1.2), |x, y| x * 0.1 - y * 0.05);
        // the front: 2.4 m, the gate, 2.4 m; the three other sides two bays each
        assert_eq!(f.fcol.len() / 8, 3 + 6);
        let w: Vec<f32> = f.fcol.chunks_exact(8).map(|r| (r[3] - r[0]).hypot(r[4] - r[1])).collect();
        assert!((w[1] - 1.2).abs() < 1e-4 && (w[0] - 2.4).abs() < 1e-4, "{w:?}");
        assert!(f.idx.iter().all(|i| (*i as usize) < f.pos.len() / 3) && f.widx.iter().all(|i| (*i as usize) < f.wv.len() / 7));
        assert_eq!(f.pos.len() / 3, f.wal.len() / 4);
        assert!(f.pos.iter().chain(&f.wv).all(|v| v.is_finite()));
    }

    #[test]
    fn strands_rise_with_the_rows_and_lean_the_way_they_are_told() {
        for (lean, left) in [(0.5, true), (-0.5, false)] {
            let mut o = spec(WELDED, 5.0, 0.0);
            o[19] = lean;
            let f = made(&[0.0, 0.0, 10.0, 0.0], &o, |_, _| 0.0);
            let s: Vec<&[f32]> = f.wv.chunks_exact(28).filter(|q| q[5] >= 4.0).collect();
            assert_eq!(s.len(), 4 * 5);
            let row = |k: usize| (s[k * 4][1], -s[k * 4][2]);
            for k in 1..5 { assert!(row(k).0 > row(k - 1).0 && (row(k).1 > row(k - 1).1) == left); }
        }
    }
}
