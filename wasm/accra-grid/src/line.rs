//! A line of towers laid out: which way each stands, which are the stout ones (a corner, an end), how high each foot is so the
//! wires clear the ground, and from those every string, wire, jumper and earth wire.
use crate::mesh::*;
use crate::tower::*;

/// floats a line's head: nodes, shape, size (tower.rs string: 0 161 kV, 1 330, 2 33), two wires a phase, age, red lamps,
/// clearance over the ground (m), how slack (1 as built)
pub const HEAD: usize = 8;
/// floats a node: x, y, ground; its own shape (-1 the line's), its own stoutness (-1 by its angle), its own foot in steps
/// (-99 by the ground), 1 if no wire goes on from it; a gantry's turn
pub const NODE: usize = 8;
/// ground heights along each span, both ends in
pub const SAMPLES: usize = 17;
/// a node that is a yard's gantry (one bay, two): no tower, its beam's and spikes' holds
pub const PORTAL: f32 = 20.0;
/// a corner of more than this takes a stout tower (degrees: GRIDCo's suspension towers take 2)
const CORNER: f32 = 2.5;

#[derive(Clone, Copy)]
pub struct Tower { pub at: P, pub turn: f32, pub shape: Option<Shape>, pub pull: bool, pub step: i32, pub bays: u32, pub line: u32, pub node: u32 }
/// a wire from a to b, `sag` under the straight line at its middle, r its radius; `twin` two of them, 0.4 m apart along `side`
#[derive(Clone, Copy)]
pub struct Wire { pub a: P, pub b: P, pub sag: f32, pub r: f32, pub mat: u8, pub twin: bool, pub side: P, pub dressed: bool, pub age: f32 }
/// a string: which (size, pulling), where, and the way it points (hanging: along the line; pulling: along its wire)
#[derive(Clone, Copy)]
pub struct Str { pub at: P, pub z: P, pub size: usize, pub pull: bool, pub age: f32 }

#[derive(Default)]
pub struct Laid { pub towers: Vec<Tower>, pub wires: Vec<Wire>, pub strings: Vec<Str>, pub ages: Vec<f32>, pub lamps: Vec<P>,
    /// a span's lowest clearance over the ground (m), in the order of the nodes
    pub clear: Vec<f32> }

/// where a shape holds its wires, with no model made
pub fn holds(t: &Tower) -> Vec<Hold> {
    let e = t.step as f32 * EXT;
    let h = |x: f32, y: f32, earth: bool| Hold { p: [x, y, 0.0], earth };
    match t.shape {
        // (a 33 kV yard's: gear.rs Gantry33)
        None if t.bays >= 2 => vec![h(1.6, 7.72, false), h(0.0, 7.72, false), h(-1.6, 7.72, false)],
        None => vec![h(PHASE, 12.0, false), h(0.0, 12.0, false), h(-PHASE, 12.0, false), h(BEAM / 2.0, 18.0, true), h(-BEAM / 2.0, 18.0, true)],
        Some(Shape::Three) => { let mut o = Vec::new(); for (y, r) in [(33.8, 3.7), (29.4, 4.35), (25.0, 3.9)] { for s in [1.0, -1.0] { o.push(h(s * r, y - 0.18 + e, false)); } } for s in [1.0, -1.0] { o.push(h(s * 2.5, 37.65 + e, true)); } o }
        Some(Shape::Triangle) => vec![h(3.55, 29.82 + e, false), h(-3.55, 24.92 + e, false), h(3.55, 20.02 + e, false), h(0.0, 34.95 + e, true)],
        Some(Shape::Delta) => vec![h(9.6, 26.42 + e, false), h(0.0, 26.42 + e, false), h(-9.6, 26.42 + e, false), h(5.5, 35.95 + e, true), h(-5.5, 35.95 + e, true)],
        Some(Shape::Multi | Shape::CableEnd) => { let mut o = Vec::new(); for k in (0..6).rev() { for s in [1.0, -1.0] { o.push(h(s * 3.4, 20.42 + k as f32 * 3.8 + e, false)); } } o.push(h(0.0, 44.95 + e, true)); o }
        Some(Shape::Terminal) => { let mut o = Vec::new(); for y in [15.6, 13.9, 12.2] { for s in [1.0, -1.0] { o.push(h(s * TERMINAL_ARM, y - 0.18 + e, false)); } } o.push(h(0.0, 19.0 + e, true)); o }
        Some(Shape::Low) => { let mut o = Vec::new(); for y in [19.1, 17.4, 15.7] { for s in [1.0, -1.0] { o.push(h(s * TERMINAL_ARM, y - 0.18 + e, false)); } } o.push(h(0.0, 22.5 + e, true)); o }
        Some(_) => vec![],
    }
}
/// which hold of one goes to which of the other
fn pairs(a: &[Hold], b: &[Hold]) -> Vec<(usize, usize)> {
    let count = |h: &[Hold]| h.iter().filter(|h| !h.earth).count();
    let (na, nb) = (count(a), count(b));
    let mut o: Vec<(usize, usize)> = if na == nb && na == 3 {
        // (one circuit: by where they stand across the line, so none cross; the highest of two on one side goes to the middle)
        let order = |h: &[Hold]| { let mut k = [0usize, 1, 2]; k.sort_by(|i, j| h[*j].p[0].total_cmp(&h[*i].p[0]).then(h[*i].p[1].total_cmp(&h[*j].p[1]))); k };
        let (p, q) = (order(a), order(b));
        (0..3).map(|k| (p[k], q[k])).collect()
    } else if na.min(nb) == 3 { (0..3).map(|k| if na == 3 { (k, k * 2) } else { (k * 2, k) }).collect() }
    else { (0..na.min(nb)).map(|k| (k, k)).collect() };
    let (ea, eb) = (a.len() - na, b.len() - nb);
    if ea > 0 && eb > 0 { for k in 0..ea.max(eb) { o.push((na + k.min(ea - 1), nb + k.min(eb - 1))); } }
    o
}
fn world(t: &Tower, p: P) -> P {
    // (x its left, z along the line; three's axes: turn counterclockwise from east by which way it goes on)
    let (s, c) = t.turn.sin_cos();
    [t.at[0] - s * p[0] + c * p[2], t.at[1] + p[1], t.at[2] - c * p[0] - s * p[2]]
}
/// how far a wire hangs under its straight line at the middle of a span (m): Tern at a fifth of its strength
pub fn sag(l: f32, slack: f32) -> f32 { l * l * 8.2e-5 * slack }
pub fn on(w: &Wire, t: f32) -> P { let mut p = mix(w.a, w.b, t); p[1] -= 4.0 * w.sag * t * (1.0 - t); p }

pub fn lay(recs: &[f32], ground: &[f32], out: &mut Laid) {
    let (mut i, mut g, mut line) = (0, 0, 0u32);
    while i + HEAD <= recs.len() {
        let h = &recs[i..i + HEAD];
        let n = h[0] as usize;
        let nodes = &recs[i + HEAD..(i + HEAD + n * NODE).min(recs.len())];
        i += HEAD + n * NODE;
        let spans = &ground[g.min(ground.len())..(g + n.saturating_sub(1) * SAMPLES).min(ground.len())];
        g += n.saturating_sub(1) * SAMPLES;
        one(h, nodes, spans, line, out);
        line += 1;
    }
}

fn one(h: &[f32], nodes: &[f32], spans: &[f32], line: u32, out: &mut Laid) {
    let n = nodes.len() / NODE;
    if n == 0 { return; }
    let nd = |k: usize| &nodes[k * NODE..(k + 1) * NODE];
    let (size, twin, age, slack) = ((h[2] as usize).min(2), h[3] > 0.5, h[4], h[7].max(0.1));
    let head = |a: usize, b: usize| (nd(b)[1] - nd(a)[1]).atan2(nd(b)[0] - nd(a)[0]);
    let gone = |k: usize| nd(k)[6] > 0.5;                    // no wires on from k
    let first = out.towers.len();
    for k in 0..n {
        let r = nd(k);
        let back = (k > 0).then(|| head(k - 1, k));
        let fore = (k + 1 < n).then(|| head(k, k + 1));
        let mut bend = 0.0;
        let turn = match (back, fore) {
            (Some(a), Some(b)) => { let mut d = b - a; while d > std::f32::consts::PI { d -= std::f32::consts::TAU; } while d < -std::f32::consts::PI { d += std::f32::consts::TAU; } bend = d; a + d * 0.5 }
            (Some(a), None) | (None, Some(a)) => a,
            _ => 0.0,
        };
        let end = k == 0 || k == n - 1 || gone(k) || gone(k - 1);
        let own = if r[3] >= 0.0 { r[3] } else { h[1] };
        let portal = own >= PORTAL;
        let shape = if portal { None } else { Some(Shape::of(own as u32)) };
        let pull = match shape { None => true, Some(Shape::Multi | Shape::CableEnd | Shape::Terminal) => true, _ if r[4] >= 0.0 => r[4] > 0.5, _ => end || bend.abs().to_degrees() > CORNER };
        let step = if portal { 0 } else if r[5] > -50.0 { (r[5] as i32).clamp(EXT_RANGE.0, EXT_RANGE.1) } else { EXT_RANGE.0 };
        // (a gantry stands as its yard does; the wires leave it whichever way they go)
        out.towers.push(Tower { at: [r[0], r[2], -r[1]], turn: if portal { r[7] } else { turn }, shape, pull, step, bays: (own - PORTAL).max(0.0) as u32 + 1, line, node: k as u32 });
        out.ages.push(age);
    }
    // the feet grow, the lower of a span's two first, until every span clears the ground
    let need = h[6];
    let drop = |t: &Tower| if t.pull { 0.0 } else { HANG[size] };
    let low = |t: &Tower| holds(t).iter().filter(|h| !h.earth).map(|h| h.p[1]).fold(f32::MAX, f32::min) + t.at[1] - drop(t);
    let clear = |a: &Tower, b: &Tower, s: &[f32]| {
        let (ya, yb) = (low(a), low(b));
        let l = (a.at[0] - b.at[0]).hypot(a.at[2] - b.at[2]);
        s.iter().enumerate().map(|(i, z)| { let t = i as f32 / (SAMPLES - 1) as f32; ya + (yb - ya) * t - 4.0 * sag(l, slack) * t * (1.0 - t) - z }).fold(f32::MAX, f32::min)
    };
    for _ in 0..n * 10 {
        let mut done = true;
        for k in 0..n.saturating_sub(1) {
            if gone(k) || spans.len() < (k + 1) * SAMPLES { continue; }
            let (a, b) = (out.towers[first + k], out.towers[first + k + 1]);
            if clear(&a, &b, &spans[k * SAMPLES..(k + 1) * SAMPLES]) >= need { continue; }
            let free = |j: usize| nd(j)[5] < -50.0 && out.towers[first + j].shape.is_some() && out.towers[first + j].step < EXT_RANGE.1;
            let j = match (free(k), free(k + 1)) { (true, true) => if low(&a) <= low(&b) { k } else { k + 1 }, (true, false) => k, (false, true) => k + 1, _ => continue };
            out.towers[first + j].step += 1;
            done = false;
        }
        if done { break; }
    }
    // the strings, then the wires between them
    let mut held: Vec<Vec<Hold>> = Vec::with_capacity(n);
    for k in 0..n { held.push(holds(&out.towers[first + k])); }
    let mut ends: Vec<Vec<[Option<P>; 2]>> = held.iter().map(|h| vec![[None, None]; h.len()]).collect();
    let r = if size == 2 { 0.0095 } else { 0.0135 };
    for k in 0..n.saturating_sub(1) {
        if gone(k) { out.clear.push(f32::MAX); continue; }
        let (a, b) = (out.towers[first + k], out.towers[first + k + 1]);
        out.clear.push(if spans.len() < (k + 1) * SAMPLES { f32::MAX } else { clear(&a, &b, &spans[k * SAMPLES..(k + 1) * SAMPLES]) });
        for (i, j) in pairs(&held[k], &held[k + 1]) {
            let earth = held[k][i].earth;
            let (pa, pb) = (world(&a, held[k][i].p), world(&b, held[k + 1][j].p));
            let l0 = len(sub(pb, pa));
            let sg = sag(l0, slack) * if earth { 0.8 } else { 1.0 };
            let (mut wa, mut wb) = (pa, pb);
            if !earth {
                // (a pulling string lies along the wire as it leaves: the straight line, tipped down by the sag's slope)
                let tip = |from: P, to: P| { let mut d = sub(to, from); d[1] -= 4.0 * sg; norm(d) };
                if a.pull { let d = tip(pa, pb); out.strings.push(Str { at: pa, z: d, size, pull: true, age }); wa = add(pa, mul(d, PULL[size])); } else { wa[1] -= HANG[size]; }
                if b.pull { let d = tip(pb, pa); out.strings.push(Str { at: pb, z: d, size, pull: true, age }); wb = add(pb, mul(d, PULL[size])); } else { wb[1] -= HANG[size]; }
            }
            ends[k][i][1] = Some(wa);
            ends[k + 1][j][0] = Some(wb);
            let d = sub(wb, wa);
            let side = norm([d[2], 0.0, -d[0]]);
            out.wires.push(Wire { a: wa, b: wb, sag: sag(len(d), slack) * if earth { 0.8 } else { 1.0 }, r: if earth { 0.0062 } else { r }, mat: mat::WIRE, twin: twin && !earth && size < 2, side, dressed: !earth, age });
        }
    }
    for k in 0..n {
        let t = out.towers[first + k];
        let z = { let (s, c) = t.turn.sin_cos(); [c, 0.0, -s] };
        let left = { let (s, c) = t.turn.sin_cos(); [-s, 0.0, -c] };
        for (i, h) in held[k].iter().enumerate() {
            let e = ends[k][i];
            if h.earth || (e[0].is_none() && e[1].is_none()) { continue; }
            if !t.pull { out.strings.push(Str { at: world(&t, h.p), z, size, pull: false, age }); continue; }
            // (at a yard's gantry: a loop to the string its bay's own wires hang from)
            if t.shape.is_none() { if let Some(p) = e[0].or(e[1]) { out.wires.push(Wire { a: p, b: sub(world(&t, h.p), [0.0, if t.bays >= 2 { 0.67 } else { HANG[0] }, 0.0]), sag: 0.5, r, mat: mat::WIRE, twin: twin && size < 2, side: left, dressed: false, age }); } continue; }
            // a stout tower's loop from one side's string to the other's, under its arm
            if let (Some(p), Some(q)) = (e[0], e[1]) {
                let under = if t.shape == Some(Shape::Triangle) { 2.6 } else { 2.2 } + if size == 1 { 0.9 } else { 0.0 };
                let m = world(&t, h.p);
                let dip = (p[1] + q[1]) * 0.5 - (m[1] - under);
                out.wires.push(Wire { a: p, b: q, sag: dip.max(0.4), r, mat: mat::WIRE, twin: twin && size < 2, side: left, dressed: false, age });
            } else if let (Some(s @ (Shape::Terminal | Shape::CableEnd)), Some(p)) = (t.shape, e[0].or(e[1])) {
                // (where the wires go underground: a loop from each one's end round to its cable's)
                let q = world(&t, tail(s, h.p[0].signum(), h.p[1] + 0.18 - t.step as f32 * EXT, t.step as f32 * EXT));
                out.wires.push(Wire { a: p, b: q, sag: if s == Shape::Terminal { 0.45 } else { 1.2 }, r: r * 0.8, mat: mat::WIRE, twin: false, side: left, dressed: false, age });
            }
        }
        if h[5] > 0.5 && t.shape.is_some() { let top = held[k].iter().map(|h| h.p[1]).fold(0.0, f32::max); out.lamps.push([t.at[0], t.at[1] + top + 0.4, t.at[2]]); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn line(shape: f32, pts: &[[f32; 2]]) -> (Vec<f32>, Vec<f32>) {
        let mut r = vec![pts.len() as f32, shape, if shape == 2.0 { 1.0 } else { 0.0 }, 1.0, 0.3, 0.0, 8.0, 1.0];
        for p in pts { r.extend([p[0], p[1], 0.0, -1.0, -1.0, -99.0, 0.0, 0.0]); }
        (r, vec![0.0; pts.len().saturating_sub(1) * SAMPLES])
    }
    #[test]
    fn holds_are_the_models_own() {
        for s in [Shape::Three, Shape::Triangle, Shape::Delta, Shape::Multi, Shape::CableEnd, Shape::Terminal, Shape::Low] { for pull in [false, true] { for step in [-2, 0, 5] {
            let m = make(s, pull, step);
            let t = Tower { at: [0.0; 3], turn: 0.0, shape: Some(s), pull, step, bays: 0, line: 0, node: 0 };
            let h = holds(&t);
            assert_eq!(h.len(), m.holds.len());
            for (a, b) in h.iter().zip(&m.holds) { assert!(len(sub(a.p, b.p)) < 0.02 && a.earth == b.earth, "{s:?} {:?} {:?}", a.p, b.p); }
        } } }
    }
    #[test]
    fn a_line_clears_the_ground_and_every_wire_meets_its_string() {
        for shape in [0.0, 1.0, 2.0] {
            let (r, mut g) = line(shape, &[[0.0, 0.0], [320.0, 0.0], [640.0, 10.0], [900.0, 260.0]]);
            // (a hill under the second span)
            for k in 0..SAMPLES { let t = k as f32 / 16.0; g[SAMPLES + k] = 9.0 * (t * std::f32::consts::PI).sin(); }
            let mut l = Laid::default();
            lay(&r, &g, &mut l);
            println!("shape {shape}: steps {:?} pull {:?} clear {:?} wires {} strings {}", l.towers.iter().map(|t| t.step).collect::<Vec<_>>(), l.towers.iter().map(|t| t.pull).collect::<Vec<_>>(), l.clear, l.wires.len(), l.strings.len());
            assert_eq!(l.towers.iter().map(|t| t.pull).collect::<Vec<_>>(), [true, false, true, true]);
            assert!(l.clear.iter().all(|c| *c >= 8.0));
            assert!(l.wires.iter().all(|w| w.sag > 0.0 && w.a.iter().chain(&w.b).all(|x| x.is_finite())));
            // each dressed wire's ends are a string's end
            for w in l.wires.iter().filter(|w| w.dressed) { for p in [w.a, w.b] {
                assert!(l.strings.iter().any(|s| { let e = if s.pull { add(s.at, mul(s.z, PULL[s.size])) } else { sub(s.at, [0.0, HANG[s.size], 0.0]) }; len(sub(e, p)) < 0.01 }));
            } }
        }
    }
    #[test]
    fn a_turned_tower_has_its_left_on_the_left() {
        // (going north: its left is west)
        let t = Tower { at: [0.0; 3], turn: std::f32::consts::FRAC_PI_2, shape: None, pull: true, step: 0, bays: 1, line: 0, node: 0 };
        let w = world(&t, [1.0, 0.0, 0.0]); assert!((w[0] + 1.0).abs() < 1e-5);
        let z = world(&t, [0.0, 0.0, 1.0]); assert!((z[2] + 1.0).abs() < 1e-5);
    }
}
