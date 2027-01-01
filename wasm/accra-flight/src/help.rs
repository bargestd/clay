//! The help over the jet's controls (docs/research/flying/README.md, decision 2). The stick asks for a bank and a climb; what moves is the same ailerons, elevator and rudder a hand would
//! move, through the same air. Without it the stick is the surfaces themselves. Nothing here adds a force.
use crate::{fly::*, jet::*, v3::V};

/// what the flight is doing, for the page and the sounds
pub mod phase { pub const TAXI: u32 = 0; pub const RUN: u32 = 1; pub const CLIMB: u32 = 2; pub const FLY: u32 = 3; pub const LAND: u32 = 4; pub const FLARE: u32 = 5; pub const STOP: u32 = 6; }
#[derive(Clone, Copy, Debug)]
pub struct Asked { pub s: [f32; 3], pub thrust: f32, pub flaps: f32, pub stop: usize, pub spoil: f32, pub brake: f32, pub trim: f32, pub steer: f32, pub phase: u32 }
/// what it remembers between steps
#[derive(Clone, Copy, Default)]
pub struct Helper { /** the sum of what the nose still lacks */ sum: f32, /** the height or the slope it keeps with the stick let go */ hold: Option<f32>, slope: f32, /** straight ahead on the runway */ keep: Option<f32>, pub phase: u32, /** the stick was the surfaces themselves at the last step */ hand: bool, leaving: bool, flown: bool, stop: f32, slow: f32 }
impl Helper { /** already flying along a slope */ pub fn fly(&mut self, path: f32) { self.phase = phase::FLY; self.slope = path; self.flown = true; } }
/// bank, climb and dive a full stick asks for (rad)
const BANK: f32 = 0.785; const CLIMB: f32 = 0.262; const DIVE: f32 = 0.21; const AWAY: f32 = 0.165;

fn wrap(a: f32) -> f32 { let t = a.rem_euclid(std::f32::consts::TAU); if t > std::f32::consts::PI { t - std::f32::consts::TAU } else { t } }

pub fn ask(j: &mut Fly, f: V, l: V, u: V, speed: f32, high: f32, press: f32) -> Asked {
    let c = j.c; let on = |b: u32| j.help & b != 0; let down = j.on[1] || j.on[2]; let mut h = j.h; let fast = speed.max(20.0);
    let bank = l.2.atan2(u.2); let pitch = f.2.clamp(-1.0, 1.0).asin(); let level = (j.v.0 * j.v.0 + j.v.1 * j.v.1).sqrt(); let path = j.v.2.atan2(level.max(1.0)); let clear = high - UP;
    let (stick, pull) = (c[inp::BANK].clamp(-1.0, 1.0), c[inp::PITCH].clamp(-1.0, 1.0)); let [along, across, glide] = j.line(); let off = wrap(j.v.0.atan2(j.v.1) - j.runway.way);
    let mut a = Asked { s: [stick, pull, c[inp::RUDDER].clamp(-1.0, 1.0)], thrust: c[inp::THRUST], flaps: 0.0, stop: 0, spoil: c[inp::SPOILERS], brake: c[inp::BRAKE], trim: j.trim, steer: 0.0, phase: h.phase };

    // ---- what it is about
    if down { if h.flown && speed > 3.0 { h.phase = phase::STOP; } else if c[inp::THRUST] > 0.6 { h.phase = phase::RUN; } else if speed < 8.0 { h.phase = phase::TAXI; h.flown = false; } if c[inp::THRUST] > 0.6 && c[inp::REVERSE] < 0.5 { h.phase = phase::RUN; h.flown = false; } h.hold = None; h.leaving = h.phase == phase::RUN; }
    else if h.leaving { h.phase = phase::CLIMB; h.flown = true; if clear > 150.0 || pull < -0.1 || (pull.abs() < 0.1 && stick.abs() > 0.1 && clear > 60.0) { h.leaving = false; } }
    else { h.flown = true; h.phase = if c[inp::GEAR] > 0.5 && clear < 600.0 && path < 0.02 { if h.phase == phase::FLARE && clear < 25.0 { phase::FLARE } else { phase::LAND } } else { phase::FLY }; }

    // ---- flaps: by the speed, or by the lever
    if on(help::FLAPS) {
        let want: f32 = if matches!(h.phase, phase::TAXI | phase::RUN) { 3.0 } else if h.phase == phase::STOP { 5.0 } else if c[inp::GEAR] > 0.5 && !h.leaving { if speed < 84.0 { 5.0 } else if speed < 92.0 { 4.0 } else if speed < 97.0 { 3.0 } else { 0.0 } } else if speed < 76.0 { 3.0 } else if speed < 84.0 { 2.0 } else { 0.0 };
        // (a stop is left only when the speed has meant it for a second)
        if want != h.stop { h.slow += DT; if h.slow > 1.0 || h.stop == 0.0 && want >= 3.0 && speed < 80.0 { h.stop = want; h.slow = 0.0; } } else { h.slow = 0.0; }
    } else { h.stop = c[inp::FLAPS].round().clamp(0.0, 5.0); }
    a.stop = h.stop as usize; a.flaps = FLAPS[a.stop][0];

    // ---- the ground: steering, straight along the runway, brakes, spoilers
    let most = 1.1 / (1.0 + (speed / 9.0) * (speed / 9.0)) + 0.02; a.steer = a.s[2] * most; if on(help::STICK) && down { a.steer = (a.s[2] + stick).clamp(-1.0, 1.0) * most; }
    // (let go of everything, standing: it stays where it is)
    if down && speed < 4.0 && c[inp::THRUST] < 0.02 && j.push == 0.0 && on(help::STICK) { a.brake = a.brake.max(0.6); }
    if down && on(help::LAND) {
        if h.phase == phase::STOP && c[inp::THRUST] < 0.2 { a.spoil = 1.0; }
        if speed > 12.0 && a.s[2].abs() < 0.05 && stick.abs() < 0.05 {
            // (on a runway: to its middle; anywhere else: the way it was going)
            let here = along > -50.0 && along < j.runway.long + 50.0 && across.abs() < 28.0 && off.abs() < 0.25; let now = f.0.atan2(f.1);
            let to = if here { h.keep = None; j.runway.way - (across * 0.012).clamp(-0.06, 0.06) } else { *h.keep.get_or_insert(now) }; let miss = wrap(to - now); let yaw = -j.w.2;
            a.steer = (miss * 1.2 - yaw * 0.9).clamp(-1.0, 1.0) * most.max(0.03); a.s[2] = (miss * 3.5 - yaw * 4.0).clamp(-1.0, 1.0);
        } else { h.keep = None; }
    } else { h.keep = None; }

    if !on(help::STICK) { h.sum = 0.0; h.hold = None; h.slope = path; if !h.hand { h.hand = true; if !down { a.trim = (a.trim - j.s[1] * ELEVATOR / TRIM).clamp(-1.0, 0.6); } } a.trim += c[inp::TRIM] * 0.12 * DT; /* the yoke is heavier the faster the air */ a.s[1] *= (3000.0 / press.max(1.0)).min(1.0); a.s[0] *= (4000.0 / press.max(1.0)).min(1.0); a.phase = h.phase; j.h = h; return a; }

    h.hand = false;
    // ---- roll: the bank asked for, got to at most 35 degrees a second; let go: level, or drawn to the runway's line
    let draw = on(help::PATH) && h.phase == phase::LAND && stick.abs() < 0.06 && off.abs() < 0.7 && along < 200.0 && along > -9000.0 && across.abs() < 60.0 - along * 0.25;
    let mut lean = stick * BANK;
    if draw { let to = (-across * 0.0042).clamp(-0.45, 0.45); lean = ((wrap(to - off)) * 1.7).clamp(-0.44, 0.44); }
    if clear < 12.0 { lean = lean.clamp(-0.12 - clear * 0.02, 0.12 + clear * 0.02); } if down { lean = 0.0; }
    let (roll, yaw, nose) = (j.w.0, -j.w.2, -j.w.1); let rate = ((lean - bank) * 1.5).clamp(-0.62, 0.62);
    let gives = press * 2.0 * SURFACES[2].area * AILERON * 8.0 / TURN.0; let damp = 2.0 * 4.9 * 13.05 * 64.0 * press / (fast * TURN.0) * 1.45; a.s[0] = ((rate - roll) * 3.0 + rate * damp) / gives.max(0.3);

    // ---- pitch: a slope, by turning the nose at a rate
    let room = if h.phase == phase::CLIMB { 0.045 } else { 0.02 }; let can = SURFACES[0].stall + SLATS * j.flaps.min(1.0) - SURFACES[0].set - 0.030; let mut want;
    if pull.abs() > 0.05 { want = if pull > 0.0 { pull * CLIMB } else { pull * DIVE }; h.hold = None; h.slope = path; if h.leaving { want = want.max(AWAY); } }
    else if h.leaving { want = AWAY * (0.55 + 0.45 * (clear / 15.0).min(1.0)); h.hold = None; }
    else if draw && glide < 90.0 && glide > -120.0 && along < 250.0 { want = -0.0524 - (glide / (level * 4.0)).clamp(-0.06, 0.06); h.hold = None; h.slope = -0.0524; }
    else if h.phase == phase::LAND && h.slope < -0.012 && h.hold.is_none() { want = h.slope.max(-0.09); }
    else { if h.hold.is_none() && path.abs() < 0.03 { h.hold = Some(j.at[2] as f32 + j.v.2 * 1.2); } want = h.hold.map_or(0.0, |z| ((z - j.at[2] as f32) / (level * 2.6)).clamp(-0.07, 0.07)); }
    // the ground comes up: the sink eased, whatever the stick says
    let sink = -j.v.2; let low = (clear - 0.5).max(0.0);
    if on(help::LAND) && !h.leaving && !down && j.gear > 0.5 && clear < 30.0 && sink > 0.0 { let ok = 0.8 + low * 0.42; if -want * level > ok || h.phase == phase::FLARE { want = want.max(-(ok / level.max(30.0)).asin()); if clear < 14.0 { h.phase = phase::FLARE; } } }
    if on(help::LAND) && h.phase == phase::FLARE && clear < 8.0 { a.thrust *= (clear / 8.0).clamp(0.0, 1.0); }
    // (and never into it from higher up)
    if on(help::LAND) && !down && !h.leaving { let least = 4.0 + clear * 0.28; if -want * level > least { want = -(least / level.max(30.0)).min(0.5).asin(); } }

    let lean = bank.clamp(-1.1, 1.1); let round = G / fast * lean.sin() * lean.tan(); let mut turn = ((want - path) * if h.phase == phase::FLARE { 1.5 } else { 0.85 }).clamp(-0.06, 0.075) + round;
    if !down { turn = turn.min((can - j.alpha) * 1.6 + 0.01); turn = turn.max((-0.10 - j.alpha) * 1.5); }
    let mut ease = 1.0;
    if down {
        // along the runway: the nose lifted at its speed, and never so far that the tail touches; after landing let down gently
        let lifts = (2.0 * MASS * G / (AIR * WING * (4.9 * (SURFACES[0].stall + SLATS) + FLAPS[a.stop][1]) * 0.94)).sqrt() * 1.08; let go = h.phase == phase::RUN && speed > lifts && (on(help::LIFT) || pull > 0.2);
        let to = if go { 0.138 } else if h.phase == phase::STOP && speed > 45.0 { 0.02 } else { -0.02 }; turn = ((to - pitch) * 1.4).clamp(-0.05, 0.085); if !go && speed < 50.0 { ease = 0.0; } if pitch > SCRAPE - 0.015 { turn = turn.min(-0.02); }
    }
    let gives = press * 2.0 * SURFACES[4].area * ELEVATOR * 17.0 / TURN.1; let miss = turn - nose; let raw = (miss * 4.0 + h.sum) / gives.max(0.06); a.s[1] = raw * ease;
    if ease == 0.0 { h.sum = 0.0; } else if raw.abs() < 1.0 || raw * miss < 0.0 { h.sum = (h.sum + miss * 7.0 * DT).clamp(-1.2, 1.2); }
    // the trim takes over what the elevator holds for long
    if !down { let by = (-a.s[1].clamp(-1.0, 1.0) * 0.10 * DT).clamp(-0.05 * DT, 0.05 * DT); a.trim += by; h.sum += by * TRIM / ELEVATOR * gives; } else if h.phase != phase::RUN { a.trim += (-0.25 - a.trim) * 0.3 * DT; }

    // ---- rudder: no slip, unless it is asked for; near the ground it lines the nose up with the runway
    if !down { let coord = G / fast * lean.sin(); let mut slip = j.slip; if h.phase == phase::FLARE && clear < 4.5 && off.abs() < 0.3 { let now = f.0.atan2(f.1); slip = wrap(j.runway.way - now) * 1.2; } a.s[2] = (a.s[2] * 0.6 + slip * 2.2 + (coord - yaw) * 2.0).clamp(-1.0, 1.0); }

    // ---- too slow: thrust comes by itself, before the wing lets go
    if !down && h.phase != phase::FLARE && j.alpha > can - room - 0.035 { a.thrust = a.thrust.max(((j.alpha - (can - room - 0.035)) / 0.03).clamp(0.0, 1.0)); }
    a.phase = h.phase; j.h = h; a
}
