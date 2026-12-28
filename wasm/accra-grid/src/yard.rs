//! A substation's yard: what stands where, out of how many lines come in and how many transformers it has, and what joins it.
//! Its frame: u right along the busbars, v towards where the high-voltage lines come in; metres. Two kinds, as they stand in Accra
//! (docs/research/power-grid): 161 kV (Mallam, Achimota: tall gantries, tubes on posts, the big transformers) and 33 kV (Tabora
//! No. 2: walled, small transformers with a fire wall between, cables in and out).
use crate::gear::{joint, Gear};
use crate::mesh::*;

/// floats of a yard's record: x, y, ground, turn (of u, counterclockwise from east), kind (0: 161 kV, 1: 33 kV), lines, transformers,
/// their kind (Gear 0 to 2), lines by cable (0: over the gantry), fire walls, control building's side (0 none, 1 right, -1 left), its
/// width, its depth, floodlights, age, transformers' paint (-1 none, else rgb), where the transformers' pen is (from where the layout
/// has it: u, v, turn; kind 2 alone), how many changes and things of its own follow. Kind 2: 33 kV, bays on both sides of the busbars
/// and the transformers in a pen apart (Tabora No. 2 as it stands); its lines are its bays, first one side then the other
pub const HEAD: usize = 20;
/// a change: part, hidden (1) or not, du, dv, dturn; a thing of its own: -1 - gear, 0, u, v, turn
pub const EDIT: usize = 5;
/// a part's number: its column * 32 + what it is there
pub const PARTS: [&str; 26] = ["gantry", "line arrester", "line current transformer", "line disconnector", "line breaker", "busbar disconnector", "busbar posts", "transformer disconnector", "transformer breaker",
    "transformer current transformer", "transformer arrester", "transformer", "cables out", "fire wall", "control building", "floodlight", "control cabinet", "cable trench", "cables in", "cable pole", "far busbar posts", "its own", "bund", "cables, low side", "", ""];

#[derive(Clone, Copy, Debug)]
pub struct Thing { pub part: u32, pub gear: Gear, pub u: f32, pub v: f32, pub turn: f32, pub size: [f32; 2] }
/// a conductor from one place to another (the yard's frame, heights over its ground): how it hangs, half thick, its material
#[derive(Clone, Copy, Debug)]
pub struct Lead { pub a: P, pub b: P, pub sag: f32, pub r: f32, pub mat: u8 }
#[derive(Default, Debug)]
pub struct Yard { pub at: P, pub turn: f32, pub age: f32, pub paint: f32, pub small: bool, pub things: Vec<Thing>, pub leads: Vec<Lead>,
    /// gantries lines are pulled to: place and column
    pub gates: Vec<(f32, f32, u32)>,
    /// how far it reaches: least u and v, most u and v
    pub rect: [f32; 4],
    /// where its gravel lies, the same way
    pub floor: [f32; 4] }

/// a cable trench's covers in lengths of 3 m, each on its own ground (one 18 m long dives into a slope)
fn covers(y: &mut Yard, u: f32, v: f32, l: f32) {
    let n = (l / 3.0).round().max(1.0) as u32;
    for k in 0..n { y.things.push(Thing { part: 32 * k + 17, gear: Gear::Trench, u: u + (k as f32 - (n as f32 - 1.0) / 2.0) * 3.0, v, turn: 0.0, size: [3.0, 0.0] }); }
}

impl Thing {
    /// a phase's joint in the yard's frame: u, height, v
    pub fn joint(&self, side: u32, p: usize) -> P { let j = joint(self.gear, side, p).unwrap_or([0.0, 3.0, 0.0]); let (s, c) = self.turn.sin_cos(); [self.u + c * j[0] + s * j[2], j[1], self.v + s * j[0] - c * j[2]] }
}

/// the record at the head of `r`, and how many floats it took
pub fn read(r: &[f32]) -> (Yard, usize) {
    use Gear::*;
    if r[4] > 1.5 { return sides(r); }
    let big = r[4] < 0.5;
    let (lines, txs) = ((r[5] as u32).min(12), (r[6] as u32).min(8));
    let tx = [TxFins, TxFans, TxSmall][(r[7] as usize).min(2)];
    let cable = r[8] > 0.5;
    let cols = lines.max(txs).max(1);
    let pi = std::f32::consts::PI;
    // (a big transformer is 12 m long: with its fire wall a column of the small yard has to be as wide)
    let pitch = if big { 15.0 } else if tx == TxSmall { 7.0 } else { 14.0 };
    let x = |c: u32| (c as f32 - (cols as f32 - 1.0) / 2.0) * pitch;
    let mut y = Yard { at: [r[0], r[2], -r[1]], turn: r[3], age: r[14], paint: r[15], small: !big, ..Default::default() };
    // rows (v) from where the lines come in to where the cables go out
    let (row, [bus, step]): (&[(u32, Gear, f32)], [f32; 2]) = if big {
        (&[(1, Arrester161, 23.0), (2, Ct161, 19.5), (3, Isolator161, 15.5), (4, Breaker161, 10.5), (5, Isolator161, 5.0)], [0.0, 4.0])
    } else { (&[(1, Arrester33, 7.0), (3, Isolator33, 4.6), (4, Breaker33, 2.2), (2, Ct33, 0.2), (5, Isolator33, -1.6)], [-4.0, 1.35]) };
    let down: &[(u32, Gear, f32)] = if big { &[(7, Isolator161, -13.5), (8, Breaker161, -18.5), (9, Ct161, -23.0), (10, Arrester161, -26.5)] } else { &[(7, Isolator33, -8.6), (8, Breaker33, -11.0), (10, Arrester33, -13.2)] };
    let (vtx, vout) = if big { (-33.5, -42.0) } else if tx == TxSmall { (-17.0, -20.6) } else { (-19.5, -27.0) };
    let put = |y: &mut Yard, part: u32, col: u32, gear: Gear, u: f32, v: f32, turn: f32| { let part = col * 32 + part; if !y.things.iter().any(|t| t.part == part) { y.things.push(Thing { part, gear, u, v, turn, size: [0.0; 2] }); } };
    for c in 0..lines {
        // (a cabinet's and a current transformer's faces look down the yard, so every device's side 1 is towards the lines)
        if cable { put(&mut y, 18, c, Sealing, x(c), if big { 26.0 } else { 11.4 }, 0.0); if !big { put(&mut y, 19, c, HPole, x(c), 9.2, 0.0); } }
        else { put(&mut y, 0, c, if big { Gantry161 } else { Gantry33 }, x(c), if big { 27.0 } else { 10.0 }, 0.0); }
        for (p, g, v) in row { put(&mut y, *p, c, *g, x(c), *v, 0.0); }
        put(&mut y, 16, c, Cabinet, x(c) + if big { 6.2 } else { 2.6 }, if big { 13.0 } else { 3.4 }, 0.0);
    }
    for c in 0..txs {
        for (p, g, v) in down { put(&mut y, *p, c, *g, x(c), *v, 0.0); }
        put(&mut y, 11, c, tx, x(c), vtx, pi);
        put(&mut y, 12, c, Sealing, x(c), vout, pi);
        if r[9] > 0.5 && c + 1 < txs { put(&mut y, 13, c, if tx == TxSmall { FireWallLow } else { FireWall }, x(c) + pitch / 2.0, vtx, pi / 2.0); }
    }
    for c in 0..=cols { put(&mut y, if c == cols { 20 } else { 6 }, c.min(cols - 1), if big { Bus161 } else { Bus33 }, x(c) - pitch / 2.0, bus - step, pi / 2.0); }
    let half = cols as f32 * pitch / 2.0;
    let (top, foot) = (if big { 33.0 } else { 14.0 }, vout - if big { 5.0 } else { 2.5 });
    y.rect = [-half - 3.5, foot, half + 3.5, top];
    if r[10].abs() > 0.5 {
        let (s, w, d) = (r[10].signum(), r[11].clamp(5.0, 40.0), r[12].clamp(4.0, 30.0));
        let (u, v) = (s * (half + 5.5 + d / 2.0), (top + foot) / 2.0);
        // (its door towards the yard)
        y.things.push(Thing { part: 14, gear: Building, u, v, turn: if s > 0.0 { -pi / 2.0 } else { pi / 2.0 }, size: [w, d] });
        if s > 0.0 { y.rect[2] = u + d / 2.0 + 3.0; } else { y.rect[0] = u - d / 2.0 - 3.0; }
        let v0 = if big { 7.8 } else { -2.9 };
        covers(&mut y, s * 2.4, v0, half * 2.0 + 4.8);
    }
    if r[13] > 0.5 { for (k, (a, b)) in [(0, 1), (2, 1), (2, 3), (0, 3)].iter().enumerate() { let (u, v) = (y.rect[*a], y.rect[*b]); let m = [(y.rect[0] + y.rect[2]) / 2.0, (y.rect[1] + y.rect[3]) / 2.0]; let (du, dv) = (m[0] - u, m[1] - v);
        // (its lamps look along its +z, which is down the yard's v)
        y.things.push(Thing { part: 32 * k as u32 + 15, gear: Flood, u: u + 1.2 * du.signum(), v: v + 1.2 * dv.signum(), turn: du.atan2(-dv), size: [0.0; 2] }); } }
    let n = changes(&mut y, r);
    y.floor = y.rect;
    // what joins it: each phase from device to device down the column, through each one; what is not there is passed over
    let at = |c: u32, p: u32| y.things.iter().find(|t| t.part == c * 32 + p).copied();
    let (r1, r2) = if big { (0.014, 0.06) } else { (0.010, 0.032) };
    let tube = |p: usize| bus - step * p as f32;
    let hb = if big { crate::gear::BUS161 } else { crate::gear::BUS33 };
    let mut leads = Vec::new();
    let mut run = |list: &[Thing], ends: &[(P, P, P)]| {
        // (`ends`: a point for each of the three phases the run starts from or ends at)
        for w in list.windows(2) { for p in 0..3 { let (a, b) = (w[0].joint(0, p), w[1].joint(1, p)); leads.push(Lead { a, b, sag: 0.05 * len(sub(a, b)), r: r1, mat: 1 }); } }
        for (a, b, k) in ends { leads.push(Lead { a: *a, b: *b, sag: k[0], r: r1, mat: 1 }); }
    };
    for c in 0..cols {
        let line: Vec<Thing> = [18, 19, 1, 3, 4, 2, 5].iter().filter_map(|p| at(c, *p)).collect();
        let mut line = line;
        line.sort_by(|a, b| b.v.total_cmp(&a.v));
        if c < lines && !line.is_empty() {
            let last = line[line.len() - 1];
            let mut e: Vec<(P, P, P)> = (0..3).map(|p| { let a = last.joint(0, p); (a, [a[0], hb, tube(p)], [0.12, 0.0, 0.0]) }).collect();
            if let Some(g) = at(c, 0) { let y1 = if big { 12.0 - crate::tower::HANG[0] } else { 7.05 }; for p in 0..3 { let j = g.joint(0, p); e.push(([j[0], y1, j[2]], line[0].joint(1, p), [0.35, 0.0, 0.0])); } }
            run(&line, &e);
        }
        if c < txs {
            let mut l: Vec<Thing> = [7, 8, 9, 10].iter().filter_map(|p| at(c, *p)).collect();
            l.sort_by(|a, b| b.v.total_cmp(&a.v));
            let tx = at(c, 11);
            let mut e: Vec<(P, P, P)> = Vec::new();
            if let Some(f) = l.first() { for p in 0..3 { let b = f.joint(1, p); e.push(([b[0], hb, tube(p)], b, [0.12, 0.0, 0.0])); } }
            // (a transformer is turned about: its first phase is the yard's third)
            if let (Some(f), Some(t)) = (l.last(), tx) { for p in 0..3 { e.push((f.joint(0, p), t.joint(0, 2 - p), [0.2, 0.0, 0.0])); } }
            if let (Some(o), Some(t)) = (at(c, 12), tx) { for p in 0..3 { e.push((t.joint(1, 2 - p), o.joint(0, 2 - p), [0.15, 0.0, 0.0])); } }
            run(&l, &e);
        }
    }
    for p in 0..3 { for c in 0..cols { let (a, b) = (x(c) - pitch / 2.0, x(c) + pitch / 2.0); let o = |k: u32, e: f32| if k == 0 { e } else { 0.0 }; leads.push(Lead { a: [a - o(c, 0.6), hb, tube(p)], b: [b + o(cols - 1 - c, 0.6), hb, tube(p)], sag: 0.0, r: r2, mat: 1 }); } }
    y.leads = leads;
    y.gates = (0..lines).filter_map(|c| at(c, 0).map(|g| (g.u, g.v, c))).collect();
    (y, HEAD + n * EDIT)
}

/// what he changed, then what he added; how many
fn changes(y: &mut Yard, r: &[f32]) -> usize {
    let n = r[HEAD - 1].max(0.0) as usize;
    for (k, e) in r[HEAD..].chunks_exact(EDIT).take(n).enumerate() {
        if e[0] < 0.0 { let g = Gear::of((-1.0 - e[0]) as u32); y.things.push(Thing { part: 32 * k as u32 + 21, gear: g, u: e[2], v: e[3], turn: e[4], size: if g == Gear::Building { [8.0, 6.0] } else { [6.0, 0.0] } }); continue; }
        let Some(i) = y.things.iter().position(|t| t.part == e[0] as u32) else { continue };
        if e[1] > 0.5 { y.things.remove(i); continue; }
        let t = &mut y.things[i];
        t.u += e[2]; t.v += e[3]; t.turn += e[4];
    }
    n
}
/// 33 kV with bays on both sides: how far apart they are, how much wider the gap in the middle is, where the pen's middle is, how
/// far apart its transformers are
const BAY: f32 = 6.5;
const MIDDLE: f32 = 4.5;
const PEN: f32 = 13.0;
fn sides(r: &[f32]) -> (Yard, usize) {
    use Gear::*;
    let pi = std::f32::consts::PI;
    let (bays, txs) = ((r[5] as u32).min(12), (r[6] as u32).min(8));
    let mut y = Yard { at: [r[0], r[2], -r[1]], turn: r[3], age: r[14], paint: r[15], small: true, ..Default::default() };
    let n = bays.div_ceil(2).max(1);
    let x = |k: u32| { let o = k as f32 - (n as f32 - 1.0) / 2.0; o * BAY + if n > 1 { (o * 4.0).clamp(-1.0, 1.0) * MIDDLE / 2.0 } else { 0.0 } };
    let mut put = |part: u32, col: u32, gear: Gear, u: f32, v: f32, turn: f32| y.things.push(Thing { part: col * 32 + part, gear, u, v, turn, size: [0.0; 2] });
    for c in 0..bays {
        let (s, u) = (if c < n { 1.0f32 } else { -1.0 }, x(c % n));
        let t = if s > 0.0 { 0.0 } else { pi };
        for (p, g, v) in [(5, Isolator33, 3.5), (4, Breaker33, 6.0), (2, Ct33, 8.1), (18, Sealing, 9.9)] { put(p, c, g, u, s * v, t); }
        put(16, c, Cabinet, u - if u == 0.0 { 2.4 } else { u.signum() * 2.4 }, s * 7.0, t);
    }
    // (a stand at each end of each run of bays)
    let half = x(n - 1) + 1.1;
    let mut posts = vec![-half, half];
    for k in 0..n - 1 { let (a, b) = (x(k), x(k + 1)); if b - a > BAY + 1.0 { posts.extend([a + 3.0, b - 3.0]); } else { posts.push((a + b) / 2.0); } }
    posts.sort_by(f32::total_cmp);
    for (k, u) in posts.iter().enumerate() { put(6, k as u32, Bus33, *u, 0.0, pi / 2.0); }
    // the pen: each transformer in its bund with its cables beside it, a wall between
    let (pu, pv, pt) = (r[16], -26.0 + r[17], r[18]);
    let (ps, pc) = pt.sin_cos();
    let tx = [TxFins, TxFans, TxSmall][(r[7] as usize).min(2)];
    let at = |a: f32, b: f32| (pu + pc * a - ps * b, pv + ps * a + pc * b);
    for c in 0..txs {
        let a = (c as f32 - (txs as f32 - 1.0) / 2.0) * PEN;
        let (u, v) = at(a, 0.0);
        put(11, c, tx, u, v, pt + pi);
        if tx == TxSmall {
            put(22, c, Bund, u, v, pt);
            let (u1, v1) = at(a, 2.55); put(12, c, Sealing, u1, v1, pt + pi);
            let (u2, v2) = at(a, -2.55); put(23, c, Sealing, u2, v2, pt);
        }
        if r[9] > 0.5 && c + 1 < txs { let (u, v) = at(a + PEN / 2.0, 0.0); put(13, c, if tx == TxSmall { FireWallLow } else { FireWall }, u, v, pt + pi / 2.0); }
    }
    y.floor = [-half, -12.8, half + 1.6, 13.4];
    covers(&mut y, 0.0, 12.6, half * 2.0);
    if r[10].abs() > 0.5 {
        let (s, w, d) = (r[10].signum(), r[11].clamp(5.0, 40.0), r[12].clamp(4.0, 30.0));
        // (over the bays from the pen, or beside them; its door towards the yard)
        let (u, v, t) = if s < 0.0 { (0.0, 17.0 + d / 2.0, 0.0) } else { (half + 6.0 + d / 2.0, 0.0, -pi / 2.0) };
        y.things.push(Thing { part: 14, gear: Building, u, v, turn: t, size: [w, d] });
    }
    if r[13] > 0.5 { for (k, (u, v)) in [(0.0, 12.0), (2.9, -11.9), (-(half - 0.8).max(3.0), 11.5), (half + 2.2, 0.0)].iter().enumerate() { y.things.push(Thing { part: 32 * k as u32 + 15, gear: Lamp, u: *u, v: *v, turn: 0.0, size: [0.0; 2] }); } }
    let m = changes(&mut y, r);
    // (as far as anything in it reaches)
    y.rect = y.floor;
    for t in &y.things { let r = match t.gear { Building => t.size[0].max(t.size[1]) / 2.0 + 2.0, TxFins | TxFans => 9.0, TxSmall => 7.0, _ => 2.5 }; y.rect = [y.rect[0].min(t.u - r), y.rect[1].min(t.v - r), y.rect[2].max(t.u + r), y.rect[3].max(t.v + r)]; }
    // what joins it: the busbars, each bay from its cables in to them, each transformer to its cables
    let find = |c: u32, p: u32| y.things.iter().find(|t| t.part == c * 32 + p).copied();
    let hb = crate::gear::BUS33;
    let tube = |p: usize| (p as f32 - 1.0) * 1.35;
    let mut leads = Vec::new();
    let mut lead = |a: P, b: P, sag: f32| leads.push(Lead { a, b, sag, r: 0.010, mat: 1 });
    for c in 0..bays {
        let bay: Vec<Thing> = [18, 2, 4, 5].iter().filter_map(|p| find(c, *p)).collect();
        for w in bay.windows(2) { for p in 0..3 { let (a, b) = (w[0].joint(0, p), w[1].joint(1, p)); lead(a, b, 0.05 * len(sub(a, b))); } }
        if let Some(l) = bay.last() { for p in 0..3 { let a = l.joint(0, p); lead(a, [a[0], hb, tube(p)], 0.12); } }
    }
    for c in 0..txs {
        let Some(t) = find(c, 11) else { continue };
        for (part, side) in [(12, 0u32), (23, 1)] { if let Some(o) = find(c, part) {
            // (phase to phase whichever way about the stand is)
            for p in 0..3 { let (a, b) = (t.joint(side, p), [o.joint(0, p), o.joint(0, 2 - p)]); let q = |q: P| len(sub(t.joint(side, 0), q)); let k = if q(o.joint(0, 0)) < q(o.joint(0, 2)) { 0 } else { 1 }; lead(a, b[k], 0.15); }
        } }
    }
    if bays > 0 { for w in posts.windows(2) { for p in 0..3 { let e = |u: f32| if u.abs() > half - 0.01 { u + 0.5 * u.signum() } else { u }; leads.push(Lead { a: [e(w[0]), hb, tube(p)], b: [e(w[1]), hb, tube(p)], sag: 0.0, r: 0.032, mat: 1 }); } } }
    y.leads = leads;
    (y, HEAD + m * EDIT)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rec(big: bool, lines: f32, tx: f32, kind: f32, cable: f32) -> Vec<f32> { vec![0.0, 0.0, 0.0, 0.0, if big { 0.0 } else { 1.0 }, lines, tx, kind, cable, 1.0, 1.0, 14.0, 9.0, 1.0, 0.3, -1.0, 0.0, 0.0, 0.0, 0.0] }
    #[test]
    fn a_yard_has_no_two_things_in_one_place_and_every_lead_is_short() {
        for (big, l, t, k, c) in [(true, 3.0, 2.0, 0.0, 0.0), (true, 2.0, 3.0, 1.0, 0.0), (false, 2.0, 2.0, 2.0, 1.0), (false, 3.0, 1.0, 0.0, 0.0)] {
            let (y, n) = read(&rec(big, l, t, k, c));
            assert_eq!(n, HEAD);
            let mut parts: Vec<u32> = y.things.iter().map(|t| t.part).collect();
            parts.sort(); let m = parts.len(); parts.dedup();
            assert_eq!(m, parts.len());
            for (i, a) in y.things.iter().enumerate() { for b in &y.things[i + 1..] { if a.gear != Gear::Trench && b.gear != Gear::Trench { assert!((a.u - b.u).hypot(a.v - b.v) > 1.3, "{a:?} {b:?}"); } } }
            for l in &y.leads { let d = len(sub(l.a, l.b)); assert!(d > 0.1 && d < if big { 15.7 } else { 14.7 }, "{l:?} {d}"); }
            println!("big {big} lines {l} tx {t}: {} things, {} leads, {:?}", y.things.len(), y.leads.len(), y.rect);
        }
    }
    #[test]
    fn bays_on_both_sides_stand_clear_of_each_other() {
        for (l, t, turn) in [(8.0, 2.0, 1.09), (5.0, 3.0, 0.0), (1.0, 1.0, 0.0), (0.0, 0.0, 0.0)] {
            let mut r = rec(false, l, t, 2.0, 1.0); r[4] = 2.0; r[10] = -1.0; r[18] = turn;
            let (y, n) = read(&r);
            assert_eq!(n, HEAD);
            let mut parts: Vec<u32> = y.things.iter().map(|t| t.part).collect();
            parts.sort(); let m = parts.len(); parts.dedup(); assert_eq!(m, parts.len());
            for (i, a) in y.things.iter().enumerate() { for b in &y.things[i + 1..] { if ![a.gear, b.gear].iter().any(|g| matches!(g, Gear::Trench | Gear::Bund)) { assert!((a.u - b.u).hypot(a.v - b.v) > 1.3, "{a:?} {b:?}"); } } }
            for l in &y.leads { let d = len(sub(l.a, l.b)); assert!(d > 0.1 && d < 6.6, "{l:?} {d}"); }
            println!("both sides: bays {l} tx {t}: {} things, {} leads", y.things.len(), y.leads.len());
        }
    }
    #[test]
    fn a_part_moved_takes_its_leads_and_one_gone_is_passed_over() {
        let mut r = rec(true, 1.0, 1.0, 0.0, 0.0);
        let a = read(&r).0;
        r[HEAD - 1] = 2.0; r.extend([4.0, 0.0, 1.0, 0.0, 0.0, 2.0, 1.0, 0.0, 0.0, 0.0]);
        let (b, n) = read(&r);
        assert_eq!(n, r.len());
        assert_eq!(b.things.len(), a.things.len() - 1);
        assert_eq!(b.leads.len(), a.leads.len() - 3);
    }
}
