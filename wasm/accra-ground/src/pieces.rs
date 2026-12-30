//! The modelled railway track's pieces (src/rail/track.ts draws them; docs/research/railways): a length of rail each side on its
//! sleepers with what holds it, at three levels, made once at load. u runs along the piece, w up, v across. The port of the
//! TypeScript in that file (29 Dec 2026), number for number: tools/rail/piececheck.mjs.
use wasm_bindgen::prelude::*;

type P3 = [f64; 3];
/// the rail's top over the ground or the formation the track lies on (track.ts RAIL_TOP)
const TOP: f64 = 0.51;
// what a face is, the look the shader gives it
const HEAD: f32 = 0.0; const RUST: f32 = 1.0; const CONCRETE: f32 = 2.0; const TIMBER: f32 = 3.0; const STEEL: f32 = 4.0; const FAST: f32 = 5.0; const RUBBER: f32 = 6.0; const PLATE: f32 = 7.0; const IRON: f32 = 8.0;
// Which sleepers it is on: 0 always; 1 only a steel one; 2 only a hardwood one (the old line's mix, chosen per sleeper in the shader from its hash; a sleeper that is gone takes neither)
const ANY: f32 = 0.0; const ON_STEEL: f32 = 1.0; const ON_WOOD: f32 = 2.0;
const SIDES: [f64; 2] = [-1.0, 1.0];

/// what a run of faces shares: colour, the middle (along the piece) of the element it belongs to, what it is, on which sleepers
#[derive(Clone, Copy)]
struct Of { c: [f32; 3], u: f64, part: f32, on: f32 }
fn of(hex: u32, u: f64, part: f32, on: f32) -> Of {
    let lin = |s: u32| { let x = ((hex >> s) & 255) as f64 / 255.0; (if x < 0.04045 { x * 0.0773993808 } else { (x * 0.9478672986 + 0.0521327014).powf(2.4) }) as f32 }; Of { c: [lin(16), lin(8), lin(0)], u, part, on }
}
/// position, normal and colour three numbers each, `s` four (the element's middle, what it is, on which sleepers, the band's coordinate on the head's top)
#[derive(Default)]
pub struct Piece { pub p: Vec<f32>, pub n: Vec<f32>, pub c: Vec<f32>, pub s: Vec<f32>, pub i: Vec<u32> }
impl Piece {
    /// a flat quad facing `out` (its winding turned to suit); `e` per corner
    fn quad(&mut self, [a, b, c, d]: [P3; 4], out: P3, o: &Of, e: [f64; 4]) {
        let mut n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt(); let l = if l == 0.0 { 1.0 } else { l }; n = n.map(|v| v / l);
        let (mut q, mut e) = ([a, b, c, d], e); if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0.0 { q = [a, d, c, b]; e = [e[0], e[3], e[2], e[1]]; n = n.map(|v| -v); }
        let base = self.p.len() as u32 / 3; for (q, e) in q.iter().zip(e) { self.p.extend(q.map(|v| v as f32)); self.n.extend(n.map(|v| v as f32)); self.c.extend(o.c); self.s.extend([o.u as f32, o.part, o.on, e as f32]); }
        self.i.extend([0, 1, 2, 0, 2, 3].map(|k| base + k));
    }
    fn face(&mut self, q: [P3; 4], out: P3, o: &Of) { self.quad(q, out, o, [0.0; 4]); }
    /// a box between two corners, its bottom left open (it stands in the ballast or on something)
    fn boxed(&mut self, a: P3, b: P3, o: &Of) {
        let (l, h): (P3, P3) = (std::array::from_fn(|k| a[k].min(b[k])), std::array::from_fn(|k| a[k].max(b[k]))); let ([u0, w0, v0], [u1, w1, v1]) = (l, h);
        self.face([[u0, w1, v0], [u1, w1, v0], [u1, w1, v1], [u0, w1, v1]], [0.0, 1.0, 0.0], o);
        self.face([[u0, w0, v0], [u1, w0, v0], [u1, w1, v0], [u0, w1, v0]], [0.0, 0.0, -1.0], o);
        self.face([[u0, w0, v1], [u1, w0, v1], [u1, w1, v1], [u0, w1, v1]], [0.0, 0.0, 1.0], o);
        self.face([[u0, w0, v0], [u0, w0, v1], [u0, w1, v1], [u0, w1, v0]], [-1.0, 0.0, 0.0], o);
        self.face([[u1, w0, v0], [u1, w0, v1], [u1, w1, v1], [u1, w1, v0]], [1.0, 0.0, 0.0], o);
    }
    /// a hexagonal bolt head or nut on the face across the track, standing out `len` towards `dir`
    fn hex(&mut self, [u, w, v]: P3, r: f64, len: f64, dir: f64, o: &Of) {
        let ring: [[f64; 2]; 6] = std::array::from_fn(|k| { let t = (k as f64 / 6.0) * std::f64::consts::PI * 2.0 + std::f64::consts::PI / 6.0; [u + t.cos() * r, w + t.sin() * r] }); let v1 = v + dir * len;
        for k in 0..6 { let ([ua, wa], [ub, wb]) = (ring[k], ring[(k + 1) % 6]); self.face([[ua, wa, v], [ub, wb, v], [ub, wb, v1], [ua, wa, v1]], [(ua + ub) / 2.0 - u, (wa + wb) / 2.0 - w, 0.0], o); }
        for k in 1..5 { let q = [ring[0], ring[k], ring[k + 1], ring[k + 1]].map(|p| [p[0], p[1], v1]); self.face(q, [0.0, 0.0, dir], o); }
    }
    /// a round bar along a path (an e-clip), four-sided, open ends
    fn bar(&mut self, path: &[P3], r: f64, o: &Of) {
        let unit = |a: P3| { let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt(); let k = 1.0 / if l == 0.0 { 1.0 } else { l }; a.map(|v| v * k) }; let cross = |a: P3, b: P3| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let rings: Vec<[P3; 4]> = (0..path.len()).map(|k| {
            let (a, b) = (path[k.saturating_sub(1)], path[(k + 1).min(path.len() - 1)]); let t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let x = unit(cross(t, if t[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] })); let y = cross(x, t);
            std::array::from_fn(|j| { let an = (j as f64 / 4.0) * std::f64::consts::PI * 2.0; let (cx, cy) = (an.cos() * r, an.sin() * r); std::array::from_fn(|q| path[k][q] + x[q] * cx + y[q] * cy) })
        }).collect();
        for k in 0..rings.len() - 1 { for j in 0..4 { let j2 = (j + 1) % 4; let (a, c, m) = (rings[k][j], rings[k + 1][j2], path[k]); self.face([a, rings[k][j2], c, rings[k + 1][j]], std::array::from_fn(|q| (a[q] + c[q]) / 2.0 - m[q]), o); } }
    }
    /// the two rails from u0 to u1, cut every `du` (the line's bend is followed between)
    fn rails(&mut self, r: &Rail, gauge: f64, lod: u32, u0: f64, u1: f64, du: f64) {
        let prof = r.profile(lod); let foot = TOP - r.h; let n = ((u1 - u0) / du + 0.5).floor().max(1.0); let (head, web) = (of(0x6a5446, 0.0, HEAD, ANY), of(0x7d5236, 0.0, RUST, ANY));
        for side in SIDES { let vc = side * (gauge / 2.0 + r.head); for e in prof.windows(2) {
            let ((va, wa, ea, ta), (vb, wb, eb, tb)) = (e[0], e[1]); let (dv, dw) = (vb - va, wb - wa); let l = (dv * dv + dw * dw).sqrt(); let l = if l == 0.0 { 1.0 } else { l };
            for j in 0..n as u32 { let at = |j: u32| u0 + ((u1 - u0) * j as f64) / n; let (ua, ub) = (at(j), at(j + 1)); let o = Of { u: (ua + ub) / 2.0, ..if ta && tb { head } else { web } }; self.quad([[ua, foot + wa, vc + va], [ub, foot + wa, vc + va], [ub, foot + wb, vc + vb], [ua, foot + wb, vc + vb]], [0.0, dv / l, -dw / l], &o, [ea, ea, eb, eb]); }
        } }
    }
}

/// a rail's half profile (v from its middle, w from its foot's underside; m)
struct Rail { h: f64, head: f64, band: f64, web: f64, foot: f64, foot_edge: f64, foot_top: f64, under: f64, side: f64, corner: f64 }
// 60E1 (EN 13674-1): 172 mm high, head 72 mm, web 16.5 mm, foot 150 mm; BS 80A (80 lb/yd): 133.35 mm high, head 63.5 mm, web 13.9 mm, foot 117.5 mm
const R60: Rail = Rail { h: 0.172, head: 0.036, band: 0.024, web: 0.00825, foot: 0.075, foot_edge: 0.0115, foot_top: 0.031, under: 0.122, side: 0.16, corner: 0.0115 };
const R80: Rail = Rail { h: 0.1334, head: 0.0318, band: 0.022, web: 0.007, foot: 0.0587, foot_edge: 0.0095, foot_top: 0.026, under: 0.092, side: 0.122, corner: 0.01 };
impl Rail {
    /// From the left foot's edge round over the head to the right one (each edge's left normal is its outside): v, w, the band's coordinate on the head's top (-1 to 1), whether it is the head's top.
    /// (The head's underside level: sloped, as the real one is, it faced down and lit by the ground, and from 16 to 19 degrees above it was a sliver seen as a row of bright dashes along the rail)
    fn profile(&self, lod: u32) -> Vec<(f64, f64, f64, bool)> {
        let r = self; let web = [(-r.web, r.foot_top + 0.012, 0.0, false), (-r.web, r.under, 0.0, false), (-r.head, r.under, 0.0, false)];
        let mut l = match lod {
            0 => [&[(-r.foot, 0.0, 0.0, false), (-r.foot, r.foot_edge, 0.0, false)][..], &web, &[(-r.head, r.side, 0.0, false), (-r.head + r.corner * 0.35, r.h - r.corner * 0.35, -1.0, true), (-r.band, r.h, -r.band / r.head, true), (0.0, r.h, 0.0, true)]].concat(),
            1 => [&[(-r.foot, r.foot_edge, 0.0, false)][..], &web, &[(-r.head, r.h, -1.0, true), (0.0, r.h, 0.0, true)]].concat(),
            _ => vec![web[2], (-r.head, r.h, -1.0, true), (0.0, r.h, 0.0, true)],
        };
        for k in (0..l.len() - 1).rev() { let (v, w, e, t) = l[k]; l.push((-v, w, -e, t)); } l
    }
}

/// the new line's: 9.6 m of welded 60E1 on sixteen concrete sleepers
fn new_piece(lod: u32) -> Piece {
    let (mut g, r, gauge, long, n) = (Piece::default(), &R60, 1.435, 9.6, 16); let sp = long / n as f64; g.rails(r, gauge, lod, 0.0, long, [sp, 2.4, 4.8][lod.min(2) as usize]); if lod > 1 { return g; }
    let seat = TOP - r.h - 0.01;      // the sleeper's top under the pad
    for j in 0..n {
        let u = (j as f64 + 0.5) * sp; let o = of(0x98948c, u, CONCRETE, ANY);      // (pale grey: n01, n08)
        if lod == 1 { g.boxed([u - 0.11, seat - 0.07, -1.3], [u + 0.11, seat, 1.3], &o); continue; }
        // the sleeper: wider under the rails, waisted and a little lower in the middle (still 1.6 cm over the ballast), its top edges chamfered, its ends square; down 7 cm into the ballast
        let xs = [-1.3, -0.98, -0.42, 0.42, 0.98, 1.3]; let hw = [0.115, 0.125, 0.1, 0.1, 0.125, 0.115]; let top = [seat - 0.004, seat, seat - 0.012, seat - 0.012, seat, seat - 0.004]; let (ch, bot) = (0.015, seat - 0.075);
        for k in 0..5 {
            let (va, vb, ha, hb, ta, tb) = (xs[k], xs[k + 1], hw[k], hw[k + 1], top[k], top[k + 1]); g.face([[u - ha + ch, ta, va], [u + ha - ch, ta, va], [u + hb - ch, tb, vb], [u - hb + ch, tb, vb]], [0.0, 1.0, 0.0], &o);
            for s in SIDES {      // chamfer, then the side down into the ballast
                g.face([[u + s * (ha - ch), ta, va], [u + s * ha, ta - ch, va], [u + s * hb, tb - ch, vb], [u + s * (hb - ch), tb, vb]], [s, 1.0, 0.0], &o);
                g.face([[u + s * ha, ta - ch, va], [u + s * ha, bot, va], [u + s * hb, bot, vb], [u + s * hb, tb - ch, vb]], [s, 0.0, 0.0], &o);
            }
        }
        for s in SIDES {
            let (v, h, t) = (1.3 * s, hw[0], top[0]); g.face([[u - h, bot, v], [u + h, bot, v], [u + h, t - ch, v], [u - h, t - ch, v]], [0.0, 0.0, s], &o);
            g.face([[u - h + ch, t, v - s * ch], [u + h - ch, t, v - s * ch], [u + h, t - ch, v], [u - h, t - ch, v]], [0.0, 1.0, s], &o);
        }
        // each rail seat: the pad's edge, a cast shoulder each side of the foot, an e-clip from each shoulder onto the foot
        for side in SIDES {
            let vc = side * (gauge / 2.0 + r.head); g.boxed([u - 0.1, seat, vc - r.foot - 0.006], [u + 0.1, seat + 0.01, vc + r.foot + 0.006], &of(0x1e1f22, u, RUBBER, ANY));
            for o in SIDES {
                let ve = vc + o * r.foot;      // the foot's edge on this side; the shoulder: cast into the sleeper, 3.5 cm over it, weathered grey iron
                g.boxed([u - 0.05, seat - 0.01, ve + o * 0.004], [u + 0.04, seat + 0.035, ve + o * 0.06], &of(0x6e6a64, u, IRON, ANY));
                // the e-clip (a 19 mm rod bent into an "e" lying on its side; n03, n08): its centre leg driven into the shoulder along the rail, the front arch up and over, the toe on the foot (on an
                // insulator), the heel arm back over the shoulder; points as (along, in over the foot from its edge, up)
                let w = seat + 0.01 + r.foot_edge;
                let e = [[-0.06, -0.035, seat + 0.022], [0.045, -0.035, seat + 0.022], [0.068, -0.03, seat + 0.038], [0.07, -0.012, seat + 0.056], [0.048, 0.004, w + 0.016], [0.015, 0.012, w + 0.008], [-0.012, 0.006, w + 0.013], [-0.038, -0.008, seat + 0.052], [-0.052, -0.03, seat + 0.046]];
                g.bar(&e.map(|[a, b, h]| [u + a, h, ve - o * b]), 0.0095, &of(0x3d4652, u, FAST, ANY)); g.boxed([u, w, ve + o * 0.004], [u + 0.035, w + 0.005, ve - o * 0.02], &of(0x2b2c2e, u, RUBBER, ANY));
            }
        }
    }
    g
}

/// the old line's: one 60 ft length of 80 lb rail each side, jointed in its middle with fishplates (a 6 mm gap), on 26 sleepers, steel or hardwood
fn old_piece(lod: u32) -> Piece {
    let (mut g, r, gauge, long, n) = (Piece::default(), &R80, 1.067, 18.288, 26); let sp = long / n as f64; let (mid, gap, du) = (long / 2.0, 0.003, [sp, 2.4, 4.8][lod.min(2) as usize]);
    g.rails(r, gauge, lod, 0.0, mid - gap, du); g.rails(r, gauge, lod, mid + gap, long, du); if lod > 1 { return g; }
    let seat = TOP - r.h;      // straight on the sleeper: no base plates (weathered grey-brown hardwood; rust-brown steel: c03, c04)
    for j in 0..n {
        let u = (j as f64 + 0.5) * sp;
        // hardwood: 1.98 x 0.254, 0.127 deep (5 cm of it in the ballast)
        g.boxed([u - 0.127, seat - 0.127, -0.99], [u + 0.127, seat, 0.99], &of(0x6b6152, u, TIMBER, ON_WOOD));
        // steel trough: a flat top 0.2 wide sloping down to 0.26 at its feet, its ends spade-shaped (here square)
        let (tw, bw, d, o) = (0.1, 0.13, 0.1, of(0x4e3a2c, u, STEEL, ON_STEEL)); g.face([[u - tw, seat, -1.0], [u + tw, seat, -1.0], [u + tw, seat, 1.0], [u - tw, seat, 1.0]], [0.0, 1.0, 0.0], &o);
        for s in SIDES {
            g.face([[u + s * tw, seat, -1.0], [u + s * bw, seat - d, -1.0], [u + s * bw, seat - d, 1.0], [u + s * tw, seat, 1.0]], [s, 0.4, 0.0], &o);
            g.face([[u - tw, seat, s], [u + tw, seat, s], [u + bw, seat - d, s * 1.03], [u - bw, seat - d, s * 1.03]], [0.0, 0.3, s], &o);
        }
        if lod == 1 { continue; }
        for side in SIDES { let vc = side * (gauge / 2.0 + r.head); for o in SIDES {
            let ve = vc + o * r.foot;      // steel: a key in each jaw (a wedge of spring steel along the foot); hardwood: two dog spikes each side, their heads over the foot's edge
            g.boxed([u - 0.06, seat, ve + o * 0.002], [u + 0.06, seat + r.foot_edge + 0.018, ve + o * 0.032], &of(0x3e342c, u, FAST, ON_STEEL));
            for a in [-0.05, 0.05] { g.boxed([u + a - 0.012, seat, ve - o * 0.008], [u + a + 0.012, seat + r.foot_edge + 0.02, ve + o * 0.02], &of(0x2f2924, u, FAST, ON_WOOD)); }
        } }
    }
    if lod == 0 {
        // the joint: a fishplate on each side of each rail's web, four bolts through (heads inside the gauge, nuts outside)
        for side in SIDES { let (vc, foot) = (side * (gauge / 2.0 + r.head), TOP - r.h); for o in SIDES {
            let vw = vc + o * r.web; g.boxed([mid - 0.23, foot + r.foot_top + 0.006, vw + o * 0.001], [mid + 0.23, foot + r.under - 0.004, vw + o * 0.021], &of(0x4a3a2e, mid, PLATE, ANY));
            for a in [-0.165, -0.06, 0.06, 0.165] { g.hex([mid + a, foot + (r.foot_top + r.under) / 2.0, vw + o * 0.021], 0.016, 0.018, o, &of(0x3a3029, mid, FAST, ANY)); }
        } }
    }
    g
}
pub fn piece(old: bool, lod: u32) -> Piece { if old { old_piece(lod) } else { new_piece(lod) } }

/// a piece for the page, read once
#[wasm_bindgen]
pub struct TrackPiece { g: Piece }
#[wasm_bindgen]
impl TrackPiece {
    #[wasm_bindgen(constructor)]
    pub fn new(old: bool, lod: u32) -> TrackPiece { TrackPiece { g: piece(old, lod) } }
    pub fn places(&self) -> Vec<f32> { self.g.p.clone() }
    pub fn normals(&self) -> Vec<f32> { self.g.n.clone() }
    pub fn colours(&self) -> Vec<f32> { self.g.c.clone() }
    pub fn marks(&self) -> Vec<f32> { self.g.s.clone() }
    /// (no piece has 65,536 corners: checked here)
    pub fn index(&self) -> Vec<u16> { assert!(self.g.p.len() / 3 < 65536); self.g.i.iter().map(|i| *i as u16).collect() }
}
