//! An engine, from recordings (bank.rs): its kind's idle loop and driving loop (and an okada's high-revs loop), each
//! played faster or slower by how its revs stand against the revs it was recorded at, crossfaded by the revs (and a
//! little by the throttle: pulling hard brings the driving loop in sooner); off the throttle it goes duller and quieter.
//! Revs and gears come from the physics for the game's vehicles; for the street's, a gearbox here makes them from speed
//! and acceleration (and with it the dip of a gear change). A lorry or bus lets its air brakes out when it stops. Under
//! it all the tyres on the road (a band of noise). Distance, side, the air's dulling and the Doppler shift on top.
//!
//! Cost: per voice per sample at most three clip reads (two samples and a lerp each), two one-pole filters and a noise
//! draw; per 32 samples a control step. A voice nobody hears (no record, faded out) costs nothing.

use crate::bank::Bank;
use crate::dsp::{air_hz, doppler, pan_gains, pole, spread, Rng};
use crate::layout::*;
use crate::room::behind;

/// how a kind's gearbox goes (the street's vehicles; the game's have the physics')
struct Gears {
    /// m/s per 1000 rpm in each gear
    ratios: &'static [f32],
    up: f32,
    up_load: f32,
    down: f32,
    /// how far the revs rise off idle with the clutch slipping as it pulls away, at full throttle
    slip: f32,
    /// the usual acceleration at full throttle (m/s²: wasm/accra-sim veh.rs amax)
    amax: f32,
    /// how long a change takes (s)
    shift: f32,
    tyre: f32,
    air_brakes: bool,
}

const CAR: Gears = Gears { ratios: &[2.0, 3.6, 5.3, 7.0, 8.8], up: 2300.0, up_load: 2200.0, down: 1200.0, slip: 1300.0, amax: 1.9, shift: 0.25, tyre: 1.0, air_brakes: false };
const DIESEL: Gears = Gears { ratios: &[1.9, 3.4, 5.2, 7.0, 8.8], up: 1900.0, up_load: 1200.0, down: 1100.0, slip: 900.0, amax: 1.9, shift: 0.3, tyre: 1.1, air_brakes: false };
const VAN: Gears = Gears { ratios: &[1.6, 2.9, 4.6, 6.4, 8.0], up: 2200.0, up_load: 1100.0, down: 1100.0, slip: 1000.0, amax: 1.5, shift: 0.3, tyre: 1.2, air_brakes: false };
const HEAVY: Gears = Gears { ratios: &[2.0, 3.0, 4.5, 6.8, 10.2, 15.6], up: 1500.0, up_load: 500.0, down: 950.0, slip: 500.0, amax: 1.0, shift: 0.45, tyre: 1.6, air_brakes: true };
const MOTO: Gears = Gears { ratios: &[1.15, 1.8, 2.5, 3.2], up: 5200.0, up_load: 2200.0, down: 2600.0, slip: 2600.0, amax: 2.6, shift: 0.12, tyre: 0.4, air_brakes: false };
// (its gears and its air are the train's own to tell)
const RAIL: Gears = Gears { tyre: 1.1, air_brakes: false, ..HEAVY };

fn gears(kind: u8) -> &'static Gears {
    match kind {
        K_PICKUP => &DIESEL,
        K_TROTRO => &VAN,
        K_TRUCK | K_BUS => &HEAVY,
        K_MOTO => &MOTO,
        K_TRAIN => &RAIL,
        _ => &CAR,
    }
}

/// the control step (samples)
pub const BLOCK: usize = 32;

pub struct Engine {
    pub id: f32,
    rec: [f32; ENG_REC],
    next: [f32; ENG_REC],
    switching: bool,
    pub live: bool,
    /// how much of it walls keep from the ear (0 .. 1), as last told and as heard
    pub behind: f32,
    kept: f32,
    rate: f32,
    rng: Rng,
    g: &'static Gears,
    // what it plays: its loops, where in each, how much of each, its pitch and level
    clips: [i32; 3],
    pos: [f32; 3],
    w: [f32; 3],
    pitch: f32,
    level: f32,
    idle: f32,
    // its revs, gear, throttle
    rpm: f32,
    load: f32,
    gear: usize,
    shift_t: f32,
    run: f32,
    flare_t: f32,
    acc_s: f32,
    moved: bool,
    brake_pos: f32,
    // filters, and where it is heard from
    tone: f32,
    ty1: f32,
    ty2: f32,
    air: f32,
    gain: f32,
    gl: f32,
    gr: f32,
    dop: f32,
}

impl Engine {
    pub fn new(rate: f32) -> Engine {
        Engine {
            id: 0.0, rec: [0.0; ENG_REC], next: [0.0; ENG_REC], switching: false, live: false, behind: 0.0, kept: 0.0, rate, rng: Rng::new(1), g: &CAR,
            clips: [-1; 3], pos: [0.0; 3], w: [0.0; 3], pitch: 1.0, level: 1.0, idle: 800.0, rpm: 0.0, load: 0.0, gear: 0,
            shift_t: 0.0, run: 0.0, flare_t: 0.0, acc_s: 0.0, moved: false, brake_pos: -1.0, tone: 0.0, ty1: 0.0, ty2: 0.0,
            air: 0.0, gain: 0.0, gl: 0.7, gr: 0.7, dop: 1.0,
        }
    }

    /// the record for this slot now (from the bus): who, what, where
    pub fn update(&mut self, r: &[f32], bank: &Bank) {
        let id = r[E_ID];
        // (one with a number in it that is none is nobody's: a single one would stay in the filters for good)
        if id == 0.0 || !r[..ENG_REC].iter().all(|v| v.is_finite()) {
            self.rec[E_FADE] = 0.0;
            self.switching = false;
            return;
        }
        // (someone new; or one that came before the bank did, which starts now it has)
        if id != self.id || !self.live {
            if self.live && self.gain > 0.003 {
                // (someone else in this slot: the last one fades in a few ms, then the new one starts)
                self.next.copy_from_slice(&r[..ENG_REC]);
                self.switching = true;
                self.rec[E_FADE] = 0.0;
                return;
            }
            self.start(r, bank);
            return;
        }
        if self.switching {
            self.next.copy_from_slice(&r[..ENG_REC]);
        } else {
            self.rec.copy_from_slice(&r[..ENG_REC]);
        }
    }

    fn start(&mut self, r: &[f32], bank: &Bank) {
        self.rec.copy_from_slice(&r[..ENG_REC]);
        self.id = r[E_ID];
        self.switching = false;
        let seed = r[E_SEED] as u32;
        let kind = (r[E_KIND] as usize).min(crate::bank::KIT_CAP - 1) as u8;
        let mut rng = Rng::new(seed ^ ((kind as u32) << 24));
        let kit = bank.kits[kind as usize];
        self.g = gears(kind);
        // its own: one of its kind's idle loops, a pitch a little off its kind's, a level
        let pick = ((seed >> 9) & 1) as usize;
        let idle = if kit.idle[pick] >= 0 { kit.idle[pick] } else { kit.idle[0] };
        self.clips = [idle, kit.drive, kit.high];
        self.pitch = kit.pitch * rng.range(0.93, 1.08);
        self.level = kit.gain * rng.range(0.85, 1.15);
        self.idle = bank.clip(idle).map_or(800.0, |c| c.rpm) * rng.range(0.96, 1.05);
        self.live = bank.ready && bank.clip(idle).is_some();
        for k in 0..3 {
            // (two of the same loop never start on the same sample)
            self.pos[k] = bank.clip(self.clips[k]).map_or(0.0, |c| rng.f() * (c.len - 1) as f32);
        }
        self.w = [0.0; 3];
        self.rng = rng;
        let speed = r[E_SPEED].abs();
        self.moved = speed > 2.0;
        self.gear = 0;
        while self.gear + 1 < self.g.ratios.len() && speed / self.g.ratios[self.gear] * 1000.0 > self.g.up {
            self.gear += 1;
        }
        self.rpm = if r[E_FLAGS] as u32 & EF_RPM != 0 { r[E_RPM] } else { (speed / self.g.ratios[self.gear] * 1000.0).max(self.idle) };
        self.load = 0.2;
        self.shift_t = 0.0;
        self.run = if r[E_FLAGS] as u32 & EF_OFF != 0 { 0.0 } else { 1.0 };
        self.flare_t = 0.0;
        self.acc_s = 0.0;
        self.brake_pos = -1.0;
        self.tone = 0.0;
        self.air = 0.0;
        self.dop = doppler(r[E_RADIAL]);
        self.gain = 0.0;
        let (gl, gr) = pan_gains(r[E_PAN]);
        self.gl = gl;
        self.gr = gr;
    }

    /// one control step over `n` samples, then the samples, added into `l` and `rr`
    pub fn render(&mut self, l: &mut [f32], rr: &mut [f32], n: usize, bank: &Bank) {
        if !self.live {
            return;
        }
        let dt = n as f32 / self.rate;
        let g = self.g;
        let r = &self.rec;
        let flags = r[E_FLAGS] as u32;
        let speed = r[E_SPEED].abs();
        // ---- revs, gear, throttle
        let off = flags & EF_OFF != 0;
        let was = self.run;
        self.run += ((if off { 0.0 } else { 1.0 }) - self.run) * (dt / if off { 0.45 } else { 0.12 }).min(1.0);
        if !off && was < 0.05 && self.run >= 0.05 {
            // (it catches: a flare of revs before it settles to idle)
            self.flare_t = 0.55;
            self.rpm = self.idle * 0.6;
        }
        self.flare_t = (self.flare_t - dt).max(0.0);
        let (mut rpm_t, mut load_t);
        if flags & EF_RPM != 0 {
            rpm_t = r[E_RPM].max(if off { 0.0 } else { self.idle * 0.9 });
            load_t = r[E_ACC].clamp(0.0, 1.0);
        } else {
            self.acc_s += (r[E_ACC] - self.acc_s) * (dt / 0.25).min(1.0);
            let braking = flags & EF_BRAKE != 0 || self.acc_s < -0.45;
            let cruise = 0.16 + (speed / 28.0) * (speed / 28.0) * 0.5;
            load_t = if braking { 0.03 } else { (cruise + self.acc_s / g.amax * 0.85).clamp(0.05, 1.0) };
            let up = g.up + g.up_load * load_t;
            let mut rpm = speed / g.ratios[self.gear] * 1000.0;
            if rpm > up && self.gear + 1 < g.ratios.len() {
                self.gear += 1;
                self.shift_t = g.shift;
                rpm = speed / g.ratios[self.gear] * 1000.0;
            } else if rpm < g.down && self.gear > 0 {
                self.gear -= 1;
                rpm = speed / g.ratios[self.gear] * 1000.0;
            }
            let slip = if self.gear == 0 && !braking { self.idle + g.slip * (self.acc_s / g.amax).clamp(0.0, 1.0) } else { 0.0 };
            rpm_t = rpm.max(slip).max(self.idle);
        }
        if self.shift_t > 0.0 {
            self.shift_t -= dt;
            load_t = 0.04;
        }
        if self.flare_t > 0.0 {
            rpm_t = rpm_t.max(self.idle * (1.0 + 0.9 * (self.flare_t / 0.55)));
            load_t = load_t.max(0.5);
        }
        if off {
            rpm_t = self.idle * 0.5;
        }
        let tau = if rpm_t > self.rpm { if g.ratios.len() == 4 { 0.07 } else { 0.11 } } else if off { 0.35 } else { 0.18 };
        self.rpm += (rpm_t - self.rpm) * (dt / tau).min(1.0);
        self.load += (load_t - self.load) * (dt / 0.08).min(1.0);
        if g.air_brakes {
            if speed > 2.5 {
                self.moved = true;
            } else if speed < 0.25 && self.moved {
                self.moved = false;
                self.brake_pos = 0.0;
            }
        }
        // ---- which loops, how fast: the driving loop comes in above idle (sooner with the throttle down), an okada's
        // high loop above the driving one
        self.dop += (doppler(r[E_RADIAL]) - self.dop) * (dt / 0.08).min(1.0);
        let ld = self.load;
        let c = [bank.clip(self.clips[0]), bank.clip(self.clips[1]), bank.clip(self.clips[2])];
        let drive_rpm = c[1].map_or(self.idle * 2.5, |k| k.rpm);
        let x = ((self.rpm - self.idle * 1.05) / ((drive_rpm - self.idle) * 0.55).max(1.0) + 0.3 * ld - 0.05).clamp(0.0, 1.0);
        let mut wd = if c[1].is_some() { x * x * (3.0 - 2.0 * x) } else { 0.0 };
        let wh = match (c[1], c[2]) {
            (Some(d), Some(h)) => {
                let y = ((self.rpm - d.rpm * 1.1) / (h.rpm - d.rpm * 1.1).max(1.0)).clamp(0.0, 1.0);
                y * y * (3.0 - 2.0 * y)
            }
            _ => 0.0,
        };
        wd *= 1.0 - wh;
        let wi = (1.0 - wd - wh).max(0.0);
        // (equal power: two loops of one engine are not the same signal)
        let w_to = [wi.sqrt(), wd.sqrt() * (0.7 + 0.3 * ld), wh.sqrt() * (0.7 + 0.3 * ld)];
        let step = bank.step * self.pitch * self.dop;
        let mut rate = [0.0f32; 3];
        for k in 0..3 {
            if let Some(cl) = c[k] {
                rate[k] = (self.rpm / cl.rpm * step).clamp(0.3, 3.0);
            }
        }
        // off the throttle a little duller; the air and the street dull it with distance
        let tone_k = pole(1800.0 + 9000.0 * ld.powf(0.7), self.rate);
        let fade = r[E_FADE].clamp(0.0, 1.0);
        // (walls between: room.rs, eased, since a car comes out from behind one at once)
        let kept = if self.behind.is_finite() { self.behind } else { 0.0 };
        self.kept += (kept - self.kept) * (dt / 0.12).min(1.0);
        let (hz, through) = behind(self.kept);
        let g_want = if self.switching { 0.0 } else { spread(r[E_DIST], 6.0) * fade * self.level * 0.8 * through };
        let g_to = self.gain + (g_want - self.gain) * (dt / if self.switching { 0.008 } else { 0.045 }).min(1.0);
        let (pl, pr) = pan_gains(r[E_PAN]);
        let ease = (dt / 0.03).min(1.0);
        let (gl_to, gr_to) = (self.gl + (pl - self.gl) * ease, self.gr + (pr - self.gr) * ease);
        let air_k = pole(air_hz(r[E_DIST]).min(hz), self.rate);
        let tyre_a = g.tyre * (speed / 22.0).powf(1.6) * 0.25;
        let tyre_k = pole(220.0 + 28.0 * speed, self.rate);
        let run = self.run;
        let bc = if self.brake_pos >= 0.0 { bank.clip(bank.air_brake) } else { None };
        // ---- the samples
        let inv = 1.0 / n as f32;
        let dw = [(w_to[0] - self.w[0]) * inv, (w_to[1] - self.w[1]) * inv, (w_to[2] - self.w[2]) * inv];
        let (dg, dgl, dgr) = ((g_to - self.gain) * inv, (gl_to - self.gl) * inv, (gr_to - self.gr) * inv);
        for i in 0..n {
            let mut s = 0.0;
            for k in 0..3 {
                self.w[k] += dw[k];
                if let Some(cl) = c[k] {
                    if self.w[k] > 0.001 {
                        s += bank.at(&cl, self.pos[k]) * self.w[k];
                        self.pos[k] += rate[k];
                        if self.pos[k] >= cl.len as f32 {
                            self.pos[k] -= cl.len as f32;
                        }
                    }
                }
            }
            self.tone += tone_k * (s - self.tone);
            let mut y = self.tone * run;
            if let Some(b) = bc {
                if self.brake_pos >= 0.0 {
                    y += bank.at(&b, self.brake_pos) * 0.6;
                    self.brake_pos += bank.step;
                    if self.brake_pos >= (b.len - 1) as f32 {
                        self.brake_pos = -1.0;
                    }
                }
            }
            let nz = self.rng.s();
            self.ty1 += tyre_k * (nz - self.ty1);
            self.ty2 += tyre_k * (self.ty1 - self.ty2);
            y += self.ty2 * tyre_a;
            self.air += air_k * (y - self.air);
            self.gain += dg;
            self.gl += dgl;
            self.gr += dgr;
            let o = self.air * self.gain;
            l[i] += o * self.gl;
            rr[i] += o * self.gr;
        }
        self.w = w_to;
        self.gain = g_to;
        self.gl = gl_to;
        self.gr = gr_to;
        if bc.is_none() {
            self.brake_pos = -1.0;
        }
        if self.gain < 1e-4 && g_want <= 0.0 {
            if self.switching {
                let next = self.next;
                self.start(&next, bank);
            } else {
                self.live = false;
                self.id = 0.0;
            }
        }
    }
}
