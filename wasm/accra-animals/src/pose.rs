//! An animal's pose from what it is doing: feet that stay where they are put down, legs folded to reach them as a leg
//! folds (the stifle and the hock together, the elbow and the knee), and the back, neck, head and tail over them.
//!
//! Each foot is lifted and set down by the gait's clock and, while it is down, is kept in the world: the body travels
//! over it. So nothing skates at any speed, in a turn, or as it stops.
use crate::math::*;
use crate::skel::*;

/// a gait: when each foot is down (its part of the stride, left fore, right fore, left hind, right hind), and the body's play
pub struct Gait { pub off: [f32; 4], pub duty: f32, pub time: f32, pub lift: f32, pub bob: f32, pub beats: f32, pub rock: f32, pub nod: f32 }
pub const WALK: Gait = Gait { off: [0.75, 0.25, 0.0, 0.5], duty: 0.62, time: 0.53, lift: 0.10, bob: 0.010, beats: 2.0, rock: 0.012, nod: 0.05 };
pub const TROT: Gait = Gait { off: [0.5, 0.0, 0.0, 0.5], duty: 0.43, time: 0.36, lift: 0.15, bob: 0.028, beats: 2.0, rock: 0.006, nod: 0.015 };
pub const CANTER: Gait = Gait { off: [0.62, 0.34, 0.34, 0.0], duty: 0.33, time: 0.30, lift: 0.19, bob: 0.040, beats: 1.0, rock: 0.075, nod: 0.09 };
const BIRD: Gait = Gait { off: [0.0, 0.5, 0.0, 0.0], duty: 0.60, time: 0.62, lift: 0.22, bob: 0.02, beats: 2.0, rock: 0.02, nod: 0.0 };
pub fn gait(k: Kind, g: usize) -> &'static Gait { if k.bird() { &BIRD } else { [&WALK, &TROT, &CANTER][g.min(2)] } }

#[derive(Clone, Copy, Default)]
pub struct Foot { pub at: [f64; 2], pub from: [f64; 2], pub t: f32, pub up: bool, pub y: f32 }

/// what the mind asks of the body; everything 0..1 is eased by the mind
#[derive(Clone, Copy, Default)]
pub struct Do { pub speed: f32, pub gait: usize, pub graze: f32, pub lie: f32, pub sit: f32, pub look: f32, pub nod: f32, pub alert: f32, pub chew: f32, pub fly: f32, pub flap: f32, pub turn: f32, pub rider: bool }

pub struct Body { pub x: f64, pub z: f64, pub y: f32, pub yaw: f32, pub clock: f32, pub feet: [Foot; 4], pub pitch: f32, pub roll: f32, pub placed: bool, pub size: f32, pub seed: f32 }
/// each bone's place and turn, in the animal's own space scaled to the world, ahead +Z
pub struct Pose { pub p: [V; NB], pub r: [M; NB] }

/// where a foot stands when nothing moves: under its own joint, the stance the model was made in only half kept
fn stand(m: &Model, l: usize) -> [f32; 2] {
    let g = leg(m.kind, l); let (h, t) = (m.head[g.first], m.tail[g.first + 3]);
    if m.kind.bird() { return [t[0], t[2]]; }
    let under = if l < 2 { m.head[g.first][2] - 0.02 * m.leg } else { h[2] - 0.12 * m.leg };
    [t[0], t[2] * 0.45 + under * 0.55]
}

/// the feet of a frame: the clock on, feet lifted and set down. `ground` gives the height at a place of the world
pub fn feet(m: &Model, b: &mut Body, d: &Do, dt: f32, mut ground: impl FnMut(f64, f64) -> f32) {
    let s = b.size; let n = if m.kind.bird() { 2 } else { 4 };
    let g = gait(m.kind, d.gait); let (sy, cy) = b.yaw.sin_cos();
    let own = |q: [f32; 2]| -> [f64; 2] { let (x, z) = (q[0] * s, q[1] * s); [b.x + (x * cy + z * sy) as f64, b.z + (z * cy - x * sy) as f64] };
    let nominal = [1.35, 3.1, 5.2][d.gait.min(2)] * (m.leg * s / 1.05).sqrt();
    let time = g.time * core::f32::consts::TAU * (m.leg * s / 9.81).sqrt() * clamp((nominal / d.speed.max(0.05)).sqrt(), 0.72, 1.7);
    let moving = d.speed > 0.04 * nominal || d.turn.abs() > 0.25;
    if moving { b.clock = frac(b.clock + dt / time); }
    let (vx, vz) = ((sy * d.speed) as f64, (cy * d.speed) as f64);
    let air = (0..n).filter(|&l| b.feet[l].up).count();
    let mut lifted = false;
    for l in 0..n {
        let mut at = stand(m, l); if l < 2 && m.kind.grazer() { at[1] += m.leg * [0.20, -0.13][l] * d.graze; } let home = own(at); let ph = frac(b.clock + g.off[l]);
        // (set down ahead of its place by half the way the body goes while it is down, so it is under it halfway)
        let ahead = (time * g.duty * 0.5) as f64; let goal = [home[0] + vx * ahead, home[1] + vz * ahead];
        let f = &mut b.feet[l];
        if !b.placed { f.at = home; f.y = ground(home[0], home[1]); f.up = false; continue; }
        if d.lie > 0.4 || d.fly > 0.02 { f.at = home; f.up = false; f.y = ground(home[0], home[1]); continue; }
        if !f.up {
            let (ex, ez) = ((f.at[0] - home[0]) as f32, (f.at[1] - home[1]) as f32); let off = (ex * ex + ez * ez).sqrt();
            let step = if moving { ph >= g.duty && ph < 0.95 } else { off > 0.07 * m.leg * s && air == 0 && !lifted };
            if step || off > 1.4 * m.leg * s { f.up = true; f.from = f.at; f.t = 0.0; lifted = true; }
        }
        if f.up {
            f.t = if moving { (f.t + dt * 0.3 / time).max((ph - g.duty) / (1.0 - g.duty)) } else { f.t + dt / (0.55 * m.leg.sqrt() + 0.12) };
            if f.t >= 1.0 || (moving && ph < g.duty && f.t > 0.02) { f.up = false; f.t = 1.0; f.at = goal; f.y = ground(goal[0], goal[1]); }
            else {
                let k = ease(f.t) as f64; f.at = [f.from[0] + (goal[0] - f.from[0]) * k, f.from[1] + (goal[1] - f.from[1]) * k];
                let gy = ground(f.at[0], f.at[1]); f.y = ease_to(f.y, gy, 20.0, dt);
            }
        }
    }
    b.placed = true;
}

fn child(m: &Model, o: &mut Pose, b: usize, r: M) {
    let p = m.par[b] as usize; o.p[b] = add(o.p[p], o.r[p].v(sub(m.head[b], m.head[p]))); o.r[b] = o.r[p].m(&r);
}

/// a leg of three pieces and a foot, folded and swung so its fetlock is at `to` (own space). `lie` bends it under instead
/// Gives how much further off that place is than the leg can stretch
fn reach(m: &Model, o: &mut Pose, l: usize, to: V, foot: f32, lie: f32) -> f32 {
    let g = leg(m.kind, l); let f = g.first; let top = o.p[g.top]; let tr = o.r[g.top];
    let p0 = add(top, tr.v(sub(m.head[f], m.head[g.top])));
    let seg: [V; 3] = [sub(m.tail[f], m.head[f]), sub(m.tail[f + 1], m.head[f + 1]), sub(m.tail[f + 2], m.head[f + 2])];
    let d = sub(to, p0); let want = (d[1] * d[1] + d[2] * d[2]).sqrt();
    let sum = |k: f32| -> (f32, f32) { let (mut y, mut z) = (0.0, 0.0); for i in 0..3 { let (s, c) = (g.fold[i] * k).sin_cos(); let q = seg[i]; y += q[1] * c - q[2] * s; z += q[1] * s + q[2] * c; } (y, z) };
    let (mut lo, mut hi) = (-0.55f32, 2.1f32);
    for _ in 0..11 { let k = (lo + hi) * 0.5; let (y, z) = sum(k); if y * y + z * z > want * want { lo = k } else { hi = k } }
    let k = (lo + hi) * 0.5; let (y, z) = sum(k);
    // (from the way the folded leg points to the way it must; an angle about the left-right line)
    let sw = turn(0.0, (d[2]).atan2(d[1]) - z.atan2(y));
    let side = clamp((d[0] - (m.tail[f + 2][0] - m.head[f][0])) / want.max(1e-3), -0.35, 0.35) * (1.0 - lie);
    let zt = M::z(side); let mut p = p0;
    for i in 0..3 {
        let a = mix(g.fold[i] * k + sw, g.lie[i], lie); let r = zt.m(&M::x(a));
                o.p[f + i] = p; o.r[f + i] = r; p = add(p, r.v(seg[i]));
    }
    o.p[f + 3] = p; o.r[f + 3] = zt.m(&M::x(mix(foot, g.lie[3], lie)));
    (want - (y * y + z * z).sqrt()).max(0.0) * (1.0 - lie)
}

/// the pose. The feet are where `feet` left them; `t` its own clock (s). The body dips where a leg would not reach
pub fn pose(m: &Model, b: &Body, d: &Do, t: f32, o: &mut Pose) {
    let mut dip = 0.0; for _ in 0..3 { let short = posed(m, b, d, t, o, dip); if short < 0.001 * m.leg { break; } dip = (dip + short * 1.6).min(0.09 * m.leg); }
}
fn posed(m: &Model, b: &Body, d: &Do, t: f32, o: &mut Pose, dip: f32) -> f32 {
    let s = b.size; let k = m.kind; let bird = k.bird(); let n = if bird { 2 } else { 4 }; let g = gait(k, d.gait); let tau = core::f32::consts::TAU;
    let go = clamp(d.speed / (0.5 * (m.leg * s).sqrt()), 0.0, 1.0); let tt = t + b.seed * 100.0;
    let paws = matches!(k, Kind::Dog | Kind::Cat);
    // the body: its bob and rock with the beats, down as it lies or sits, on the slope
    let beat = (b.clock + 0.06) * g.beats * tau; let breath = (tt * (1.6 / (m.leg * s).sqrt().max(0.3))).sin();
    let mut y = m.leg * (-0.012 - g.bob * beat.cos() * go + 0.0012 * breath);
    // (lying: how far the belly comes down, a cow's flattened under it; and the rump down on the ground)
    let (low, rump) = match k { Kind::Horse => (1.04, 0.18), Kind::Cattle => (1.20, 0.12), Kind::Goat => (0.97, 0.08), _ => (if paws { 0.90 } else { 0.86 }, 0.0) }; let down = m.belly * low;
    y -= down * d.lie;
    let sit = d.sit; y -= m.leg * 0.50 * sit + dip;
    // (how far a grazer's neck and head are too short for the ground, 0 to 1: its head only hangs low, it does not kneel to reach)
    let short = if bird || d.graze < 0.01 { 0.0 } else { let l = |a: V, b: V| { let q = sub(b, a); (q[1] * q[1] + q[2] * q[2]).sqrt() }; clamp((m.head[NECK0][1] - 0.86 * (l(m.head[NECK0], m.head[HEAD]) + l(m.head[HEAD], m.nose))) / (0.40 * m.leg), 0.0, 1.0) * d.graze };
    let mut pitch = b.pitch + g.rock * ((b.clock + 0.1) * tau).sin() * go - sit * 0.62 - rump * d.lie + if bird { 0.0 } else { 0.02 * d.graze };
    if bird { pitch += 0.42 * d.graze + d.fly * 0.05; if d.fly > 0.0 { y += 0.012 * m.leg * (d.flap).cos() * d.fly; } }
    let sway = (b.clock * tau).sin() * go * if g.beats > 1.5 { 0.018 } else { 0.008 };
    o.r[ROOT] = M::x(pitch).m(&M::z(b.roll + sway)); // (yaw is the draw's)
    let piv = if bird { m.head[ROOT] } else { [0.0, m.head[ROOT][1], mix((m.head[ROOT][2] + m.head[CHEST][2]) * 0.5, m.head[HIND][2], sit)] };
    o.p[ROOT] = add(add(piv, [0.0, y, 0.0]), o.r[ROOT].v(sub(m.head[ROOT], piv)));
    let bend = clamp(d.turn, -1.2, 1.2) * 0.16;
    let to_own = |f: &Foot| -> V { let (dx, dz) = ((f.at[0] - b.x) as f32 / s, (f.at[1] - b.z) as f32 / s); let (sy, cy) = b.yaw.sin_cos(); [dx * cy - dz * sy, (f.y - b.y) / s, dx * sy + dz * cy] };
    let ground_at = |z: f32| -> f32 { // the ground under a point ahead, by the feet's own heights
        if bird { return (b.feet[0].y + b.feet[1].y) * 0.5 / s - b.y / s; }
        let (f, h) = ((b.feet[0].y + b.feet[1].y) * 0.5, (b.feet[2].y + b.feet[3].y) * 0.5); let (zf, zh) = (m.head[FORE][2], m.head[HIND][2]); mix(h, f, clamp((z - zh) / (zf - zh), 0.0, 1.8)) / s - b.y / s
    };
    if !bird {
        child(m, o, SPINE, M::y(bend + sway * 0.8).m(&M::x(0.02 * breath * 0.3 + d.sit * 0.12)));
        child(m, o, CHEST, M::y(bend).m(&M::x(d.sit * 0.10 + 0.16 * d.graze - g.rock * 0.6 * ((b.clock + 0.1) * tau).sin() * go)));
        // the neck and head: down to the ground to graze by as much as it takes, held against the body's rocking, looking about
        let nod = g.nod * ((b.clock * g.beats) * tau + 0.8).sin() * go + d.nod; let hold = -(pitch - b.pitch) * 0.75 + d.sit * 0.10;
        let up = d.alert * -0.16 - go * if d.gait > 0 { 0.05 } else { 0.0 } + d.lie * if paws { 0.0 } else { -0.05 };
        let look = d.look * (1.0 - 0.6 * d.graze);
        let neck = |o: &mut Pose, a: f32| { // (the neck is stretched a little as it goes down, as a grazer's is)
            let long = 1.0 + (0.02 + 0.06 * short) * a.max(0.0);
            child(m, o, NECK0, M::y(bend + look * 0.30).m(&M::x(hold + up + nod * 0.6 + a * 0.88)));
            child(m, o, NECK1, M::y(bend + look * 0.35).m(&M::x(up * 0.4 + nod * 0.5 + a * 0.06)));
            o.p[NECK1] = add(o.p[NECK0], o.r[NECK0].v(mul(sub(m.head[NECK1], m.head[NECK0]), long)));
            child(m, o, HEAD, M::y(look * 0.45).m(&M::x(-up * 1.2 - nod * 0.7 - a * 0.66 - pitch * 0.2)));
            o.p[HEAD] = add(o.p[NECK1], o.r[NECK1].v(mul(sub(m.head[HEAD], m.head[NECK1]), long)));
        };
        neck(o, 0.0);
        if d.graze > 0.01 {
            let (mut lo, mut hi) = (0.0f32, 2.05f32 - if k.grazer() { 0.55 * short } else { 0.0 });
            for _ in 0..8 { let a = (lo + hi) * 0.5; neck(o, a); let q = add(o.p[HEAD], o.r[HEAD].v(sub(m.nose, m.head[HEAD]))); if q[1] > ground_at(q[2]) + 0.004 * m.leg { lo = a } else { hi = a } }
            let lift = 0.05 * (0.5 + 0.5 * (tt * 0.9).sin()); neck(o, (lo + hi) * 0.5 * d.graze - lift * d.graze);
        }
        let ch = d.chew * (0.05 + 0.05 * (tt * 8.0).sin()).max(0.0) + if paws { 0.03 + 0.03 * (tt * 11.0).sin() } else { 0.0 } * go;
        child(m, o, JAW, M::x(ch));
        let flick = |q: f32| { let c = frac(q); if c < 0.05 { (c / 0.05 * tau).sin() } else { 0.0 } };
        child(m, o, EARL, M::x(0.18 * flick(tt * 0.21 + b.seed)).m(&M::z(-0.30 * flick(tt * 0.17))));
        child(m, o, EARR, M::x(0.18 * flick(tt * 0.19 + 0.4)).m(&M::z(0.30 * flick(tt * 0.13 + b.seed * 3.0))));
        // the tail: a dog's wags when it has time to, a grazer's swings at the flies, all trail a run
        let (wag, rate, lift): (f32, f32, f32) = match k { Kind::Dog => (0.42 * (1.0 - 0.6 * go) * clamp((tt * 0.23).sin() * 2.0 + 0.6, 0.0, 1.0), 15.0, 0.10 * go), Kind::Cat => (0.22, 1.9, 0.0), _ => (0.34 * clamp((tt * 0.37).sin() * 3.0 - 0.8, 0.05, 1.0), 4.4, if d.gait > 0 { 0.30 * go } else { 0.05 * go }) };
        for i in 0..3 { child(m, o, TAIL0 + i, M::y(wag * (tt * rate - i as f32 * 0.8).sin() - bend).m(&M::x((lift * 0.8 + 0.05 * (b.clock * tau * 2.0 - i as f32).sin() * go) * [1.0, 0.6, 0.4][i] + (if paws { d.lie * [-0.2, 0.0, 0.1][i] - d.sit * [-0.35, 0.0, 0.0][i] } else { d.lie * [0.30, 0.30, 0.55][i] })))); }
        for i in 0..2 { // the shoulder blade slides with its leg
            let f = to_own(&b.feet[i]); let a = clamp((f[2] - stand(m, i)[1]) / m.leg, -0.5, 0.5);
            child(m, o, FORE + i * 5, M::x(-0.38 * a * (1.0 - d.lie) + 0.12 * d.lie));
        }
    } else {
        child(m, o, B_CHEST, M::x(0.0));
        // the head is held still while the body goes on under it, then thrown forward
        let c = frac(b.clock * 2.0); let thr = if c < 0.68 { mix(1.0, -1.0, c / 0.68) } else { mix(-1.0, 1.0, ease((c - 0.68) / 0.32)) } * go * (1.0 - d.graze);
        let neck = |o: &mut Pose, a: f32| {
            let q = thr * 0.30 - d.alert * 0.35 - pitch * 0.5 * (1.0 - d.graze) + d.fly * 0.1;
            child(m, o, B_NECK0, M::y(d.look * 0.4).m(&M::x(q + a * 0.9))); child(m, o, B_NECK1, M::y(d.look * 0.3).m(&M::x(-q * 0.6 + a * 0.35 + d.nod * 0.5))); child(m, o, B_HEAD, M::y(d.look * 0.5).m(&M::x(-q * 0.4 - a * 0.45 + d.nod)));
        };
        neck(o, 0.0);
        if d.graze > 0.01 {
            let (mut lo, mut hi) = (0.0f32, 1.7f32);
            for _ in 0..8 { let a = (lo + hi) * 0.5; neck(o, a); let q = add(o.p[B_HEAD], o.r[B_HEAD].v(sub(m.nose, m.head[B_HEAD]))); if q[1] > ground_at(q[2]) { lo = a } else { hi = a } }
            neck(o, (lo + hi) * 0.5 * d.graze);
        }
        child(m, o, B_TAIL, M::x(0.06 * (tt * 1.3).sin() - 0.25 * d.graze * 0.3));
        for i in 0..2 {
            let q = if i == 0 { 1.0 } else { -1.0 }; let w = B_WING + i * 3; let fl = d.fly;
            let up = if fl > 0.0 { let (r, t) = (m.head[w], m.tail[w + 2]); (t[1] - r[1]).atan2((t[0] - r[0]).abs()) - 0.155 } else { 0.0 }; // (how high the model holds its wings)
            let a = (0.12 + 0.85 * d.flap.sin() - up) * fl; let a1 = 0.55 * (d.flap - 0.9).sin() * fl; let a2 = 0.45 * (d.flap - 1.6).sin() * fl;
            child(m, o, w, M::z(q * a)); child(m, o, w + 1, M::z(q * a1)); child(m, o, w + 2, M::z(q * a2));
        }
    }
    // the legs, from the feet's places: the hoof tips onto its toe before it lifts, folds back, and comes down flat
    let mut short = 0.0f32;
    for l in 0..n {
        let f = &b.feet[l]; let c = leg(k, l); let toe = m.tail[c.first + 3]; let fet = m.head[c.first + 3]; let mut at = to_own(f);
        let ph = frac(b.clock + g.off[l]); let run = 1.0 + 0.5 * d.gait as f32;
        let tip = if f.up { let u = f.t; (if u < 0.45 { mix(0.55, 1.05, ease(u / 0.45)) } else { mix(1.05, -0.12, ease((u - 0.45) / 0.5)) }) * go.max(0.35) }
            else if go > 0.0 && d.speed > 0.0 { let u = ph / g.duty; if u > 0.72 && u < 1.0 { 0.55 * ease((u - 0.72) / 0.28) * go } else { 0.0 } } else { 0.0 };
        let tip = tip * if bird { 0.8 } else { run.min(1.4) };
        if f.up { let u = f.t; at[1] += m.leg * g.lift * mix(0.45, 1.0, go) * (core::f32::consts::PI * u.powf(0.8)).sin().max(0.0); }
        // (the toe is what stands on the ground: the fetlock over it by the hoof's own turn)
        let slope = b.pitch * 0.8; let ft = if f.up { tip } else { tip + slope }; let lx = toe[0];
        let up = M::x(ft).v([0.0, fet[1] - 0.0, fet[2] - toe[2]]); let to = [at[0] - lx + fet[0], at[1] + up[1], at[2] + up[2]];
        let lie = if d.fly > 0.0 { d.fly } else if sit > 0.0 && l >= 2 { sit } else { d.lie };
        let q = reach(m, o, l, to, ft, lie); if !f.up { short = short.max(q); }
    }
    short
}
