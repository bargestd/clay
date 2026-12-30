//! The railway among the roads (src/gen/roads.ts; Rust since 20 Dec 2026, bit for bit): its ballast, the bridges and banks
//! laid by hand (pipeline railbridges.py, from Street View), and the plain sleepers and rails of the presets without the
//! modelled track (src/rail/track.ts).
//!
//! A span is a single-track deck (accra_ground::deck, `track`), each bank a formation on earth slopes, stone-pitched by the
//! abutment, which closes the bank's end under the span with a concrete face.
use super::decks::Place;
use super::detail::facing;
use super::line::{at, length, walk};
use super::mesh::{Batch, Decal};
use super::poly::{hi, lo};
use super::surf::{ROAD_Y, WHITE};
use crate::walls::hyp;
use accra_ground::ballast;
use accra_ground::crossings::{Field, RAIL_TOP};
use accra_ground::deck::{Deck, Make, FLAG_BANDS};
use accra_ground::drape::On;
use accra_ground::terrain::Terrain;

const CONCRETE_OLD: u8 = 4;
const LATERITE: u8 = 6;
const TURF: u8 = 11;
const PITCH: u8 = 12;
pub const BALLAST: u8 = 15;

/// The ballast: crushed stone (Kobina, 30 Oct 2026: "brown sand ballast instead of gravel"), the cribs between the sleepers
/// filled to 3 cm under their tops, a shoulder 0.35 m past their ends, then 1:1.5 down to a foot 4.2 m wide. Its top since
/// 10 Dec 2026 by the gauge, was 0.33 for both: the new line's concrete sleepers stand 1.6 to 2.8 cm proud of it, n08; the
/// old line's steel and hardwood ones, straight under the rail's foot, 3 cm, c03; src/rail/track.ts
const TOP: f64 = 0.30;
const TOP_CAPE: f64 = 0.345;
const CREST: f64 = 1.6;
const FOOT: f64 = 2.1;
/// the toe's tint: laterite dust washed and blown into the lowest stones
const TOE: [u8; 3] = [206, 172, 138];

/// the banks: the slope's run a metre, how far out a toe may go, how deep it is buried, how far from an abutment the slope is
/// stone-pitched, the abutment wall's width past the formation, its height over it and its depth, and how low the bank has
/// come down to the ground
const SLOPE: f64 = 1.5;
const TOE_MAX: f64 = 30.0;
const BURY: f64 = 0.3;
const PITCHED: f64 = 14.0;
const WALL_W: f64 = 0.9;
const WALL_UP: f64 = 0.15;
const WALL_D: f64 = 0.45;
const FLAT: f64 = 0.06;
const BANK_TOP: [u8; 3] = [196, 170, 150];
const WALL: [u8; 3] = [178, 174, 166];

/// a line with, where it is up on a bridge or a bank, its formation's height at each point
struct Line { p: Vec<f64>, z: Option<Heights> }
/// heights along a line, from those at its points
struct Heights { cum: Vec<f64>, z: Vec<f64> }
impl Heights {
    fn new(p: &[f64], z: Vec<f64>) -> Heights {
        let mut cum = vec![0.0];
        for i in 1..z.len() { cum.push(cum[i - 1] + hyp(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); }
        Heights { cum, z }
    }
    fn at(&self, d: f64) -> f64 {
        let (c, z, n) = (&self.cum, &self.z, self.z.len());
        if d <= 0.0 { return z[0]; }
        if d >= c[n - 1] { return z[n - 1]; }
        let mut i = 1;
        while c[i] < d { i += 1; }
        z[i - 1] + (z[i] - z[i - 1]) * ((d - c[i - 1]) / hi(1e-9, c[i] - c[i - 1]))
    }
}

/// the ballast along a line: on its formation, or on the ground (the crest level with the ground at the line, each foot on
/// the ground where it stands, a few centimetres into it)
/// `shaped` (Quality.ballast): each foot out along the bank's own slope to where the ground is (accra_ground::ballast) and
/// ragged by a hand, the toe dusted by the earth it stands in. Off: as it was
fn ballast(on: &On, x: Option<&Field>, l: &Line, gauge: f64, shaped: bool, ts: &mut Vec<f64>, s: &mut Batch) {
    let top = if gauge < 1.3 { TOP_CAPE } else { TOP };
    let near = if l.z.is_none() { near_drops(x, &l.p) } else { None };
    let mut prev: Option<[u32; 4]> = None;
    walk(on, near.as_deref().unwrap_or(&l.p), 0.0, ts, |q| {
        // (on the ground, the track comes down to the road at a sunk level crossing: crossings.rs drop_at. The bank goes
        // into the ground with it, but its top is held at the ground, a strip of stones the rails' heads stand out of
        // (by 1.2 cm by the road, 2 cm or more beyond), until the bank comes up out of the ground again: not a wedge of
        // it, nor rails on bare earth. Not under the crossing's own panel, 6 mm over it)
        let (dr, h) = match (&l.z, x) {
            (Some(z), _) => (0.0, z.at(q.along)),
            (None, Some(x)) => { let d = x.drop_at(q.x, q.y); (d, q.h - d) }
            _ => (0.0, q.h),
        };
        let mut zt = h + top;
        if dr > 0.0 && x.is_some_and(|x| x.lift_at(q.x, q.y) == 0.0) {
            let hold = lo(q.h + 0.02, h + RAIL_TOP - 0.012);
            if hold >= q.h { zt = hi(zt, hold); }
        }
        let foot = |o: f64| { let (px, py) = (q.x + q.nx * o, q.y + q.ny * o); (px, py, if l.z.is_some() { h + 0.01 } else { lo(on.h(px, py) - 0.03, zt - 0.05) }) };
        let out = |side: f64| {
            if !shaped || l.z.is_some() { return side * FOOT; }
            let o = ballast::foot(zt, |o| on.h(q.x + q.nx * side * o, q.y + q.ny * side * o));
            // (sums of waves with no common length, their phase by the side: no period to see)
            let a = q.along + side * 37.0;
            side * (o + 0.07 * (a * 0.83).sin() + 0.05 * (a * 1.97 + 1.3).sin() + 0.03 * (a * 4.31).sin())
        };
        let (fl, fr) = (foot(out(1.0)), foot(out(-1.0)));
        let toe = if shaped { TOE } else { WHITE };
        let cur = [s.v(fl.0, fl.1, fl.2, BALLAST, toe), s.v(q.x + q.nx * CREST, q.y + q.ny * CREST, zt, BALLAST, WHITE),
            s.v(q.x - q.nx * CREST, q.y - q.ny * CREST, zt, BALLAST, WHITE), s.v(fr.0, fr.1, fr.2, BALLAST, toe)];
        if let Some(p) = prev { for k in 0..3 { s.quad(p[k], p[k + 1], cur[k + 1], cur[k]); } }
        prev = Some(cur);
    });
}

/// A line with more points where the track comes down to a sunk level crossing (every 2 m there), so the ballast and Low's
/// rails follow its descent as the modelled track does, not a line between points metres apart (none: the line as it is)
fn near_drops(x: Option<&Field>, p: &[f64]) -> Option<Vec<f64>> {
    let x = x?;
    let mut out: Option<Vec<f64>> = None;
    for k in 0..(p.len() / 2).max(1) - 1 {
        let (ax, ay, bx, by) = (p[2 * k], p[2 * k + 1], p[2 * k + 2], p[2 * k + 3]);
        let len = hyp(bx - ax, by - ay);
        // (does the segment come near one: its points every 8 m looked at; the descent is 20 m long each side)
        let m8 = hi(1.0, (len / 8.0).ceil());
        let near = len > 2.5 && (0..=m8 as usize).any(|q| x.drop_at(ax + ((bx - ax) * q as f64) / m8, ay + ((by - ay) * q as f64) / m8) > 0.0);
        if near {
            let o = out.get_or_insert_with(|| p[..2 * k + 2].to_vec());
            let m = (len / 2.0).ceil();
            for q in 1..m as usize { o.extend_from_slice(&[ax + ((bx - ax) * q as f64) / m, ay + ((by - ay) * q as f64) / m]); }
        }
        if let Some(o) = &mut out { o.extend_from_slice(&[bx, by]); }
    }
    out
}

/// A railway line's ballast carried on from its ends to just clear of the table of a crossing it stops at or short of
/// (Field::reach_table), along the crossing's line, or its end drawn back there when it lies within the table; its ends on
/// the chunk's border left as they are
fn to_tables(x: Option<&Field>, p: &[f64], b: &[f64; 4]) -> Vec<f64> {
    let n = p.len() / 2;
    let (Some(x), true) = (x, n >= 2) else { return p.to_vec() };
    // the points to put past end `e` (its neighbour `q`), and whether `e` itself goes (drawn back: the one point instead)
    let end = |e: usize, q: usize| -> (Vec<[f64; 2]>, bool) {
        let (px, py) = (p[2 * e], p[2 * e + 1]);
        if (px - b[0]).abs() < 0.05 || (px - b[2]).abs() < 0.05 || (py - b[1]).abs() < 0.05 || (py - b[3]).abs() < 0.05 { return (Vec::new(), false); }
        let (ux, uy) = (px - p[2 * q], py - p[2 * q + 1]);
        let l = accra_ground::js::or1(hyp(ux, uy));
        let Some((i, [from, to, ahead])) = x.reach_table(px, py, ux / l, uy / l, CREST) else { return (Vec::new(), false) };
        let c = &x.x[i];
        if ahead < 0.0 {
            // (drawn back no further than the point before it)
            return if (to - from).abs() >= l - 0.05 { (Vec::new(), false) } else { (vec![c.point(to, 0.0)], true) };
        }
        let m = hi(1.0, ((to - from).abs() / 2.0).ceil());
        ((1..=m as usize).map(|j| c.point(from + (to - from) * (j as f64 / m), 0.0)).collect(), false)
    };
    let ((h, h0), (t, t0)) = (end(0, 1), end(n - 1, n - 2));
    let mut out = Vec::with_capacity(p.len() + 2 * (h.len() + t.len()));
    // (the head's points in reverse: from the table back to the line's first point)
    for q in h.iter().rev() { out.extend_from_slice(q); }
    out.extend_from_slice(&p[2 * h0 as usize..p.len() - 2 * t0 as usize]);
    for q in &t { out.extend_from_slice(q); }
    out
}

/// a staged railway record: its kind (3 a span, 4 a bank, else a line on the ground), width, gauge, and its points' x, y,
/// height (the pipeline's) and flags
struct Rec<'a> { kind: f64, w: f64, gauge: f64, q: &'a [f64] }
fn read<'a>(a: &'a [f64], k: &mut usize) -> Rec<'a> {
    let h = &a[*k..*k + 4];
    let n = 4 * h[3] as usize;
    *k += 4 + n;
    Rec { kind: h[0], w: h[1], gauge: h[2], q: &a[*k - n..*k] }
}
/// its line and its formation over the rendered terrain at each point (the pipeline's heights are over its bilinear DTM),
/// absolute, and those heights over the ground
fn formation(on: &On, t: &Terrain, r: &Rec) -> (Line, Vec<f64>) {
    let p: Vec<f64> = r.q.chunks_exact(4).flat_map(|q| [q[0], q[1]]).collect();
    if r.kind < 3.0 || r.kind >= 30.0 { return (Line { p, z: None }, Vec::new()); }
    // (a span as Deck::new lays it; a bank meets the ground where it comes down, a road's height over it before that)
    let e: Vec<f64> = r.q.chunks_exact(4).map(|q| hi(0.0, q[2] - t.height_at(q[0], q[1]))).collect();
    let z = r.q.chunks_exact(4).zip(&e).map(|(q, &e)| on.h(q[0], q[1]) + if r.kind == 3.0 { hi(ROAD_Y + 0.02, e) } else if e < FLAT { e } else { hi(ROAD_Y, e) }).collect();
    (Line { z: Some(Heights::new(&p, z)), p }, e)
}

/// The staged lines on the ground opened at the level crossings put on them in the editor (`cuts`: middle and half the way across, m), as the pipeline opens
/// the city's own at theirs: each line's points outside the circles, its ends on them. Written back over `a`; how many records there are now
pub fn open_at(a: &mut Vec<f64>, n: usize, cuts: &[[f64; 3]]) -> usize {
    let (mut o, mut made, mut k) = (Vec::with_capacity(a.len()), 0, 0);
    for _ in 0..n {
        let r = read(a, &mut k); let p: Vec<[f64; 4]> = r.q.chunks_exact(4).map(|q| [q[0], q[1], q[2], q[3]]).collect();
        let mut put = |run: &mut Vec<[f64; 4]>| { if run.len() > 1 { o.extend([r.kind, r.w, r.gauge, run.len() as f64]); o.extend(run.iter().flatten()); made += 1; } run.clear(); };
        let mut run: Vec<[f64; 4]> = vec![];
        for w in p.windows(2) {
            let (d, l2) = ([w[1][0] - w[0][0], w[1][1] - w[0][1]], (w[1][0] - w[0][0]).powi(2) + (w[1][1] - w[0][1]).powi(2)); if l2 < 1e-9 { continue; }
            // the parts of this piece inside a circle, in order along it
            let mut gone: Vec<[f64; 2]> = cuts.iter().filter_map(|c| { let e = [w[0][0] - c[0], w[0][1] - c[1]]; let b = (e[0] * d[0] + e[1] * d[1]) / l2; let h = b * b - (e[0] * e[0] + e[1] * e[1] - c[2] * c[2]) / l2; if h <= 0.0 { return None; }
                let (t0, t1) = ((-b - h.sqrt()).max(0.0), (-b + h.sqrt()).min(1.0)); (t1 > t0).then_some([t0, t1]) }).collect(); gone.sort_by(|x, y| x[0].total_cmp(&y[0]));
            let on = |t: f64| [w[0][0] + d[0] * t, w[0][1] + d[1] * t, w[0][2] + (w[1][2] - w[0][2]) * t, w[0][3]];
            let mut t = 0.0; for g in gone { if g[0] > t { if run.is_empty() { run.push(on(t)); } run.push(on(g[0])); } put(&mut run); t = f64::max(t, g[1]); }
            if t < 1.0 { if run.is_empty() { run.push(on(t)); } run.push(w[1]); }
        }
        put(&mut run);
    }
    *a = o; made
}
#[cfg(test)]
#[test]
fn opened() {
    let line = [30.0, 0.0, 1.435, 3.0, 0.0, 0.0, 0.0, 0.0, 10.0, 0.0, 0.0, 0.0, 30.0, 0.0, 0.0, 0.0];
    let mut a = line.to_vec(); assert_eq!(open_at(&mut a, 1, &[[12.0, 1.0, 5.0]]), 2); let h = 24f64.sqrt();
    assert_eq!(a[3], 2.0); assert!((a[8] - (12.0 - h)).abs() < 1e-9 && (a[12 + 4] - (12.0 + h)).abs() < 1e-9 && a[a.len() - 4] == 30.0);
    let mut a = line.to_vec(); assert_eq!(open_at(&mut a, 1, &[[100.0, 0.0, 5.0]]), 1); assert_eq!(a, line); let mut a = line.to_vec(); assert_eq!(open_at(&mut a, 1, &[[15.0, 0.0, 40.0]]), 0);
}

/// `n` staged records: each span, bank or line on the ground with its ballast
pub fn beds(place: &Place, t: &Terrain, x: Option<&Field>, a: &[f64], n: usize, shaped: bool, ts: &mut Vec<f64>, s: &mut Batch) {
    let (on, mut k) = (place.on, 0);
    for _ in 0..n {
        let r = read(a, &mut k);
        let (mut l, e) = formation(on, t, &r);
        match &l.z {
            None => l.p = to_tables(x, &l.p, &place.b),
            _ if e.len() < 2 => continue,
            Some(z) if r.kind == 3.0 => {
                let line: Vec<_> = l.p.chunks_exact(2).zip(&z.z).map(|(p, z)| (p[0], p[1], z - on.h(p[0], p[1]), 0)).collect();
                let Some(d) = Deck::new(Make { w: r.w, span: true, track: true, layer: BALLAST, ..Default::default() }, &line, place) else { continue };
                d.build(&Place { railed: true, ..*place }, s, &mut Decal::default());
            }
            Some(z) => bank(on, &r, &l.p, z, &e, s),
        }
        ballast(on, x, &l, r.gauge, shaped, ts, s);
    }
}

/// a bank's section at a point: centre, unit left normal (mitred), and either side how far out its slope meets the ground,
/// and the ground there
struct Section { x: f64, y: f64, z: f64, nx: f64, ny: f64, up: bool, o: [f64; 2], g: [f64; 2] }
const SIDES: [(usize, f64); 2] = [(0, 1.0), (1, -1.0)];

/// The formation (laterite, the ballast on it), the slopes down to the ground either side at 1:1.5 (stone-pitched near the
/// abutment, grass beyond) and, at the abutment, a concrete face over the bank's whole end
fn bank(on: &On, r: &Rec, p: &[f64], h: &Heights, e: &[f64], s: &mut Batch) {
    let (n, hb, cum) = (e.len(), r.w / 2.0, &h.cum);
    let total = cum[n - 1];
    let fl = |i: usize| r.q[4 * i + 3] as u32;
    let abut = [fl(0) & 4 != 0, fl(n - 1) & 4 != 0];
    let sec: Vec<Section> = (0..n).map(|i| {
        let (x, y, a, b) = (p[2 * i], p[2 * i + 1], i.saturating_sub(1), (n - 1).min(i + 1));
        let (tx, ty) = (p[2 * b] - p[2 * a], p[2 * b + 1] - p[2 * a + 1]);
        let tl = accra_ground::js::or1(hyp(tx, ty));
        let (nx, ny, z) = (-(ty / tl), tx / tl, h.z[i]);
        let (mut o, mut g) = ([hb; 2], [0.0; 2]);
        for (j, sd) in SIDES {
            let ground = |off: f64| on.h(x + nx * sd * off, y + ny * sd * off);
            // out to where the slope meets the ground (twice: the ground at the first guess's toe)
            let mut off = hb + SLOPE * hi(0.0, z - ground(hb));
            for _ in 0..2 { off = lo(hb + TOE_MAX, hb + SLOPE * hi(0.0, z - ground(off))); }
            o[j] = off;
            g[j] = ground(off);
        }
        Section { x, y, z, nx, ny, up: e[i] >= FLAT, o, g }
    }).collect();
    let pitched = |i: usize| (abut[0] && cum[i] < PITCHED) || (abut[1] && total - cum[i] < PITCHED);
    for i in 1..n {
        let (a, b) = (&sec[i - 1], &sec[i]);
        if !a.up && !b.up { continue; }                                  // (where it has come down, the ballast alone, on the ground)
        let at = |q: &Section, off: f64, h: f64| [q.x + q.nx * off, q.y + q.ny * off, h];
        // the formation's top, facing up
        facing(s, [at(a, hb, a.z), at(a, -hb, a.z), at(b, -hb, b.z), at(b, hb, b.z)], LATERITE, BANK_TOP, [0.0, 0.0, 1.0]);
        // the slopes, facing out and up
        let layer = if pitched(i - 1) || pitched(i) { PITCH } else { TURF };
        for (j, sd) in SIDES {
            facing(s, [at(a, sd * hb, a.z), at(b, sd * hb, b.z), at(b, sd * b.o[j], b.g[j] - BURY), at(a, sd * a.o[j], a.g[j] - BURY)], layer, WHITE, [(a.nx + b.nx) * sd, (a.ny + b.ny) * sd, 1.0]);
        }
    }
    // the abutments: a concrete wall across the bank's end, its foot painted in the flag's bands (Street View, Liberation
    // Road), and beyond its sides the slopes turning to spill towards the road as stone-pitched cones, as far as the room in
    // front of it allows (pipeline railbridges.py, flag bits 4-7), a concrete wing closing each cone's inner side
    for (i, nb, is) in [(0, 1, abut[0]), (n - 1, n - 2, abut[1])] {
        if !is { continue; }
        let a = &sec[i];
        // out of the bank, towards the span
        let (ux, uy) = (a.x - sec[nb].x, a.y - sec[nb].y);
        let ul = accra_ground::js::or1(hyp(ux, uy));
        let (ux, uy) = (ux / ul, uy / ul);
        let (room, ww, top) = (((fl(i) >> 4) & 15) as f64 * 0.5, hb + WALL_W, a.z + WALL_UP);
        let at = |off: f64, du: f64, h: f64| [a.x + a.nx * off + ux * du, a.y + a.ny * off + uy * du, h];
        // the wall's face, in bands up from the ground at its two ends
        let (gl, gr) = (on.h(a.x + a.nx * ww, a.y + a.ny * ww), on.h(a.x - a.nx * ww, a.y - a.ny * ww));
        let (mut h0l, mut h0r) = (gl - BURY, gr - BURY);
        for (up, col) in FLAG_BANDS {
            let (h1l, h1r) = (lo(top, gl + up), lo(top, gr + up));
            if h1l > h0l && h1r > h0r { facing(s, [at(ww, 0.0, h0l), at(ww, 0.0, h1l), at(-ww, 0.0, h1r), at(-ww, 0.0, h0r)], CONCRETE_OLD, col, [ux, uy, 0.0]); }
            h0l = hi(h0l, h1l);
            h0r = hi(h0r, h1r);
        }
        if top > h0l || top > h0r { facing(s, [at(ww, 0.0, h0l), at(ww, 0.0, top), at(-ww, 0.0, top), at(-ww, 0.0, h0r)], CONCRETE_OLD, WALL, [ux, uy, 0.0]); }
        facing(s, [at(ww, 0.0, top), at(-ww, 0.0, top), at(-ww, -WALL_D, top), at(ww, -WALL_D, top)], CONCRETE_OLD, WALL, [0.0, 0.0, 1.0]);
        for (j, sd) in SIDES {
            let (o, gt) = (a.o[j], a.g[j] - BURY);
            // the slope's end at the bank's last section: from its edge (hb, z) to its toe (o, gt)
            let zs = |off: f64| if o - hb < 1e-3 { a.z } else { a.z + ((off - hb) / (o - hb)) * (gt - a.z) };
            // the wall's side above that slope
            let zw = hi(zs(ww), gt);
            facing(s, [at(sd * ww, 0.0, top), at(sd * ww, 0.0, zw), at(sd * ww, -WALL_D, zw), at(sd * ww, -WALL_D, top)], CONCRETE_OLD, WALL, [a.nx * sd, a.ny * sd, 0.0]);
            if o <= ww + 0.05 { continue; }
            // the cone: strips from the wall out to the toe, each spilling forward by its height over the ground at 1:1.5
            const K: usize = 4;
            let mut prev: Option<([f64; 3], [f64; 3])> = None;
            for q in 0..=K {
                let off = ww + ((o - ww) * q as f64) / K as f64;
                let t = at(sd * off, 0.0, hi(zs(off), gt));
                let f = lo(room, SLOPE * hi(0.0, t[2] - on.h(t[0], t[1])));
                let mut c = at(sd * off, f, 0.0);
                c[2] = on.h(c[0], c[1]) - BURY;
                if q == 0 && f > 0.05 {
                    // the wing: the cone's inner side, from the wall's corner to the cone's foot
                    let w = at(sd * ww, 0.0, gl * (if sd > 0.0 { 1.0 } else { 0.0 }) + gr * (if sd > 0.0 { 0.0 } else { 1.0 }) - BURY);
                    facing(s, [t, c, w, w], CONCRETE_OLD, WALL, [-a.nx * sd, -a.ny * sd, 0.0]);
                }
                if let Some((pt, pc)) = prev { facing(s, [pt, t, c, pc], PITCH, WHITE, [ux, uy, 0.8]); }
                prev = Some((t, c));
            }
        }
    }
}

/// `n` staged records' sleepers every 0.62 m, 0.24 to 0.36 m up and bedded in the ballast to 3 cm under their tops, and the
/// two rails on them: over the ground, or over the formation of a railway up on a bridge or a bank
pub fn sleepers(on: &On, t: &Terrain, x: Option<&Field>, a: &[f64], n: usize, ts: &mut Vec<f64>, s: &mut Batch) {
    const SL: [u8; 3] = [150, 146, 138];
    const STEEL: [u8; 3] = [96, 88, 80];
    let drop = |px: f64, py: f64| x.map_or(0.0, |x| x.drop_at(px, py));
    let mut k = 0;
    for _ in 0..n {
        let r = read(a, &mut k);
        let (l, e) = formation(on, t, &r);
        if l.z.is_some() && e.len() < 2 { continue; }
        let (total, mut d) = (length(&l.p), 0.3);
        while d < total {
            let Some([px, py, nx, ny]) = at(&l.p, d) else { break };
            let (tx, ty) = (ny, -nx);                                    // along the track
            let h = match &l.z { Some(z) => z.at(d), None => on.h(px, py) - drop(px, py) } + 0.24;
            let c = [[-1.25, -0.11], [1.25, -0.11], [1.25, 0.11], [-1.25, 0.11]].map(|[a, b]: [f64; 2]| [px + nx * a + tx * b, py + ny * a + ty * b]);
            let top = c.map(|[x, y]| s.v(x, y, h + 0.12, CONCRETE_OLD, SL));
            let bot = c.map(|[x, y]| s.v(x, y, h + 0.06, CONCRETE_OLD, SL));      // (the rest is in the ballast)
            s.quad(top[0], top[3], top[2], top[1]);                      // corners run clockwise in map view
            for k in 0..4 { let q = (k + 1) % 4; s.quad(bot[q], bot[k], top[k], top[q]); }
            d += 0.62;
        }
        let near = if l.z.is_none() { near_drops(x, &l.p) } else { None };
        for sgn in [-1.0, 1.0] {
            let mut prev: Option<[u32; 4]> = None;
            walk(on, near.as_deref().unwrap_or(&l.p), 0.0, ts, |q| {
                let (px, py) = (q.x + q.nx * sgn * r.gauge / 2.0, q.y + q.ny * sgn * r.gauge / 2.0);
                let z = match &l.z { Some(z) => z.at(q.along), None => q.h - drop(q.x, q.y) } + 0.51;
                let cur = [(1.0, 0.15), (1.0, 0.0), (-1.0, 0.0), (-1.0, 0.15)].map(|(o, dn): (f64, f64)| {
                    let (ox, oy) = (q.nx * 0.035, q.ny * 0.035);
                    let (vx, vy) = if o > 0.0 { (px + ox, py + oy) } else { (px - ox, py - oy) };
                    s.v(vx, vy, if dn > 0.0 { z - dn } else { z }, CONCRETE_OLD, STEEL)
                });
                if let Some(p) = prev { for k in 0..3 { s.quad(p[k], cur[k], cur[k + 1], p[k + 1]); s.quad(p[k], p[k + 1], cur[k + 1], cur[k]); } }
                prev = Some(cur);
            });
        }
    }
}
