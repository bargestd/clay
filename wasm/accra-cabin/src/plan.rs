//! Where an inside goes in a body: felt out of its glass, its doors and its skin. What the pack says of a cabin was guessed from a triangle here and there (a windscreen's foot on the
//! bonnet, a wheel in the driver's chest): little of it is kept. tools/npc/insideplan.py writes it down, and what a person put right by hand.
use crate::fit::*;
use crate::mesh::*;

/// what was felt, for the plan and to be looked at
#[derive(Debug, Default, Clone)]
pub struct Felt { pub door: (f32, f32), pub low: f32, pub sill: f32, pub shield: Option<[f32; 4]>, pub rear: Option<[f32; 4]>, pub wall: f32, pub lid: f32, pub nose: f32, pub half: f32, pub roof: f32, pub tyre: f32 }

pub fn feel(b: &Body, doors: &[Door], belt: f32, roof: f32) -> Felt {
    let mut f = Felt::default(); let front: Vec<&Door> = doors.iter().filter(|d| d.panel == 0).collect();
    f.door = front.iter().fold((0.0, 0.0), |s, d| { let a = d.along(); let n = front.len() as f32; (s.0 + a.0 / n, s.1 + a.1 / n) }); f.low = front.iter().map(|d| d.low()).fold(f32::MAX, f32::min); f.sill = front.first().map_or(belt, |d| d.sill(0.5 * (f.door.0 + f.door.1)));
    // (a window along the middle line: its foot and its head, x and y of each)
    let glass = |x: f32, z: f32| b.glass.hit([x, belt - 0.45, z], [1e-4, 1.0, 1e-4], 2.0, 0, false).map(|h| belt - 0.45 + h.t);
    let run = |from: f32, way: f32, zs: &[f32]| -> Option<[f32; 4]> {
        let mut o: Option<[f32; 4]> = None; let mut k = 0; let mut miss = 0;
        while k < 330 { let x = from + way * 0.01 * k as f32; let y = zs.iter().filter_map(|&z| glass(x, z)).fold(f32::NAN, f32::min);
            if y.is_finite() { let w = o.get_or_insert([x, y, x, y]); if y < w[1] { w[0] = x; w[1] = y; } if y > w[3] { w[2] = x; w[3] = y; } miss = 0; } else if o.is_some() { miss += 1; if miss > 6 { break; } }
            k += 1; }
        o.filter(|w| w[3] - w[1] > 0.12)
    };
    let mid = 0.5 * (f.door.0 + f.door.1); // (a post down its middle: beside that)
    let at = |from: f32, way: f32| run(from, way, &[0.12, -0.12, 0.3]).or_else(|| run(from, way, &[0.5, -0.5])); f.shield = at(mid + 0.1, 1.0); f.rear = at(mid - 0.1, -1.0);
    f.wall = [belt - 0.12, belt - 0.2, belt - 0.3].iter().filter_map(|&y| b.solid.hit([mid, y, 0.05], [-1.0, 1e-4, 1e-4], 9.0, 0, false)).map(|h| mid - h.t).fold(9.0, f32::min);
    if let Some((_, x)) = b.panel(4) { f.lid = x.0; } if let Some((_, x)) = b.panel(3) { f.nose = x.1; }
    f.half = b.out(mid, f.sill - 0.09, 1.0).unwrap_or(0.0); f.roof = b.up(mid, belt + 0.1, 0.0).map_or(roof, |t| belt + 0.1 + t); f.tyre = b.tyre.map_or(0.0, |t| t.3);
    f
}

/// what is behind the last seats: a boot under a lid, a hold with doors at the back, or a wall
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { Car, Van, Cab }
/// where everything goes (src/npc/cabins.json has it as it stands here, or as it was put by hand)
#[derive(Debug, Clone)]
pub struct Plan { pub frame: [f32; 7], pub hip: V, pub floor: f32, pub wheel: [f32; 7], pub rows: Vec<f32>, pub boot: f32, pub nose: f32 }

/// `frame`: the cabin's box as packed (windscreen's foot, back, the roof's two ends, the windows' foot, the roof, half its width); `long`: the vehicle
pub fn plan(w: &Felt, frame: &[f32], kind: Kind, long: f32) -> Plan {
    let mut b: [f32; 7] = frame.try_into().unwrap(); let (van, car, cab) = (kind == Kind::Van, kind == Kind::Car, kind == Kind::Cab); let round = |x: f32| (x * 200.0).round() / 200.0;
    if let Some(s) = w.shield { b[0] = s[0] + 0.015; b[2] = s[2] - 0.04; } else { b[0] = b[0].min(w.door.1 + 0.45); b[2] = b[2].min(b[0] - 0.05); }
    if let Some(s) = w.rear { b[3] = s[2] + 0.02; } else if cab { b[3] = w.wall + 0.09; }
    b[4] = w.sill - 0.033; if !van { b[5] = w.roof; } b[1] = w.wall;
    // (a door's thickness in from its skin at the windows' foot)
    if !(w.half - 0.22..=w.half - 0.10).contains(&b[6]) { b[6] = w.half - 0.18; }
    // The driver: as far behind the windscreen's foot as it is in a car (Loom's in the Golf, by eye), in its door and before what is behind; as high as the windows' foot has it, with room for a head
    let back = if car { f32::MIN } else { w.wall + 0.50 };
    let x = match kind { Kind::Van => b[0] - 0.913, Kind::Car => (b[0] - 1.075).max(w.door.0 + 0.2).min(w.door.1 - 0.85), Kind::Cab => (b[0] - 0.96).max(w.door.0 + 0.2).min(w.door.1 - 0.78).max(back).min(b[0] - 0.72) };
    let mut y = (w.sill - 0.433).min(w.roof - 0.82);
    let floor = if van { w.low + 0.12 } else { (y - 0.36).clamp(w.low - 0.04, w.low + 0.10) }; y = y.max(floor + 0.17);
    let z = -b[6] * if van { 0.49 } else if cab { 0.56 } else { 0.616 };
    let hip = [x, y, z].map(round);
    let wheel = if van { [hip[0] + 0.33, hip[1] + 0.27, hip[2], -0.906, 0.423, 0.0, 0.2] } else { [hip[0] + 0.31, hip[1] + 0.385, hip[2], -0.93, 0.368, 0.0, 0.188] };
    // The rows behind: a leg's length back, before the back wheels and what is behind
    let mut rows = vec![];
    if van { let mut x = hip[0] - 0.975; while x > w.wall + 0.95 { rows.push(round(x)); x -= 0.82; } }
    else { let last = if cab { w.wall + 0.46 } else { (w.tyre + 0.12).max(w.wall + 0.75) }; let x = (hip[0] - 0.78).max(last); if hip[0] - x > 0.45 { rows.push(round(x)); if car && w.roof > 1.65 && x - w.wall > 1.75 { rows.push(round(x - 0.86)); } } }
    Plan { frame: b.map(round), hip, floor: round(floor), wheel: wheel.map(|x| (x * 1000.0).round() / 1000.0), rows, boot: round(if car { w.wall + 0.21 } else { w.wall + 0.02 }), nose: round(if w.nose > 0.5 { w.nose - 0.10 } else { long * 0.5 - 0.25 }) }
}
