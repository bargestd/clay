//! The street mind (docs/game/street-mind.md): who each driver is, the choices they make when something holds them up,
//! the horn as a language, and the breaking of deadlocks. Step 1 of the design: nothing waits forever.
//!
//! Every choice is a **decision with a slot**: a fixed list of inputs (numbers of about 0 to 1) and of outputs. The
//! rules here make it, unless a trained network has been set for it (`mind_net`): then the network does, and the
//! rules' answer is still worked out beside it and counted against it (`mind_agree`). With recording on
//! (`mind_record`), each decision's inputs and the rules' answer go into a ring the host can read out: the training set
//! for a network that learns to do what the rules do first, and then better. A network is a small dense one (N_IN ->
//! N_HID -> N_HID -> N_OUT, ReLU between), evaluated on the stack: 1,536 multiply-adds a decision, nothing allocated.
//!
//! Nothing here depends on the quality preset: a driver decides the same on Low as on Ultra.

use crate::util::{hash32, unit};

/// inputs and outputs of a decision, and the hidden layers' width of a network that makes one
pub const N_IN: usize = 12;
pub const N_OUT: usize = 4;
pub const N_HID: usize = 32;
/// weights of a network: W1 (N_HID x N_IN), b1, W2 (N_HID x N_HID), b2, W3 (N_OUT x N_HID), b3, each row after row
pub const NET_LEN: usize = N_HID * N_IN + N_HID + N_HID * N_HID + N_HID + N_OUT * N_HID + N_OUT;

/// a driver held up by something that is not a light, a stop or plain traffic ahead (held_in for the inputs, and the
/// outputs: the horn, 0 none, 1 a tap, 2 two taps, 3 a long one; going round, above 0.5; how much of the lane over
/// the middle it will take to go round, 0 to 1; the gap it will take into another lane, as a share of the usual one)
pub const D_HELD: usize = 0;
/// a driver coming the other way on a road of one lane each way, where a queue stands behind something stuck in the
/// other lane and asks to be let through (yield_in for the inputs; the outputs: stop short and let them through,
/// above 0.5; flash the lights to say so, above 0.5; two unused). Kobina, 27 Oct 2026: flashing means "go ahead"
pub const D_YIELD: usize = 1;
pub const N_DEC: usize = 2;

/// asks to be let through (Brain::ask_*): how many at once, how long one lasts unless asked again (s), the longest
/// anyone stops to let a queue through (s), and how far beyond the far end of what is stuck the one letting them
/// through stops (m: room for the one going round to get back into its lane)
pub const ASK_CAP: usize = 32;
const ASK_LIFE: f32 = 1.0;
const YIELD_MAX: f32 = 15.0;
const YIELD_ROOM: f32 = 14.0;

/// the parts off at the start (Brain::off)
pub const OFF_AT_START: u32 = 1;

/// records in the ring, and a record's floats: the decision, the agent's slot, the inputs, the rules' outputs
pub const REC_CAP: usize = 8192;
pub const REC_W: usize = 2 + N_IN + N_OUT;

/// horns: a horn is not sounded within this many metres of another sounded less than HORN_GAP seconds ago (one horn
/// for the whole city every 2.5 s, as it was, left the city quiet and a jam silent)
pub const EAR_R: f32 = 45.0;
pub const HORN_GAP: f32 = 2.0;
const HORN_RING: usize = 16;

/// the horn's patterns, as the sound gets them (the voice's bits above the two of the kind: horn_voice)
pub const H_TAP: u8 = 1;
pub const H_TWO: u8 = 2;
pub const H_LONG: u8 = 3;

/// A driver's nature: four numbers of 0 to 1 from its seed, a byte each: boldness (low byte), patience, kindness,
/// curiosity. Boldness centres on 0.3 (Kobina, 27 Oct 2026: "3 out of 10": most wait; passing over the middle only
/// with a long clear gap, along the kerb rarely), with a bold few up to 0.95; okadas and trotros a little bolder.
#[inline]
pub fn nature(seed: u32, okada: bool, trotro: bool) -> u32 {
    let h = hash32(seed ^ 0x6d1d_5eed);
    let (u1, u2, u3) = (unit(h), unit(h.rotate_right(9)), unit(h.rotate_right(17)));
    let mut b = 0.3 + (u1 + u2 - 1.0) * 0.28;
    if u3 < 0.08 {
        b = 0.6 + u3 * 4.3;
    }
    if okada { b += 0.2 } else if trotro { b += 0.12 }
    let h2 = hash32(h ^ 0x9e37_79b9);
    let (u4, u5) = (unit(h2), unit(h2.rotate_right(11)));
    // patience: most near the middle, a few short-fused, a few with all day
    let p = ((u4 + u5) * 0.5).clamp(0.0, 1.0);
    let (k, c) = (unit(h2.rotate_right(19)), unit(hash32(h2)));
    let q = |v: f32| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u32;
    q(b) | q(p) << 8 | q(k) << 16 | q(c) << 24
}

#[inline]
pub fn bold(n: u32) -> f32 { (n & 255) as f32 * (1.0 / 255.0) }
#[inline]
pub fn patience(n: u32) -> f32 { (n >> 8 & 255) as f32 * (1.0 / 255.0) }
#[inline]
pub fn kindness(n: u32) -> f32 { (n >> 16 & 255) as f32 * (1.0 / 255.0) }

/// how long it waits before it counts itself held up (s): 3 to 10, by its patience
#[inline]
pub fn wait_s(n: u32) -> f32 { 3.0 + 7.0 * patience(n) }

/// The thresholds of getting nowhere the vehicles' rules had as constants (veh.rs: 9 s to creep through what gap
/// there is, 14 s to stop waiting for a gap at a give way, 40 s to go regardless), each driver's own: 0.6 to 1.5 times
/// them by patience, and the bold a little sooner
#[inline]
pub fn jam_k(n: u32) -> f32 { (0.6 + 0.9 * patience(n)) * (1.0 - 0.25 * bold(n)) }

pub struct Brain {
    /// per decision: a network's weights (empty: none) and whether it makes the decision
    nets: [Vec<f32>; N_DEC],
    on: [bool; N_DEC],
    /// per decision: how often the network's choice and the rules' were the same, and how many it made
    agree: [[u32; 2]; N_DEC],
    /// the training ring: records written in all (the newest at (n - 1) % REC_CAP), and whether to write
    rec: Vec<f32>,
    rec_n: u32,
    rec_on: bool,
    /// horns sounded lately: east, north, when
    horns: [[f32; 3]; HORN_RING],
    horn_k: usize,
    /// deadlocks broken, lights flashed to let another go, and decisions made, since the start (the checks read them)
    pub broken: u32,
    pub flashes: u32,
    pub decided: u32,
    /// the step's deadlock search: when each vehicle was last visited (the step), so each is walked once
    pub stamp: Vec<u32>,
    pub chain: Vec<u32>,
    /// asks to be let through, posted by those waiting to go round something stuck on a road of one lane each way and
    /// read by those coming the other way: the directed edge of the way they come (NONE: free), where along it to stop
    /// (m), when last asked, when first asked, and the ask's number (so each driver decides once an ask); and until
    /// when any ask is live (no ask: nobody looks)
    ask_de: [u32; ASK_CAP],
    ask_s: [f32; ASK_CAP],
    ask_t: [f32; ASK_CAP],
    ask_since: [f32; ASK_CAP],
    ask_id: [u32; ASK_CAP],
    ask_next: u32,
    pub ask_live: f32,
    /// asks posted and drivers who stopped to let a queue through, since the start (the checks)
    pub asks: u32,
    pub yields: u32,
    /// drivers who decided whether to let a queue through
    pub yield_asked: u32,
    /// parts switched off (the checks' A/B: mind_off, native only): 1 the deadlock breaker, 2 thinking when held, 4
    /// asking to be let through (and so letting through). The
    /// breaker starts off: given the go, a vehicle in a deadlock crept into the next one, and at central Accra the
    /// vehicles standing over a minute were 43 with it against 36 without (three seeds, 4 Nov 2026); each driver's
    /// patience ends a deadlock as it is
    pub off: u32,
}

impl Brain {
    pub fn new(veh_cap: usize) -> Brain {
        Brain {
            nets: Default::default(), on: [false; N_DEC], agree: [[0; 2]; N_DEC], rec: Vec::new(), rec_n: 0, rec_on: false,
            horns: [[0.0, 0.0, -100.0]; HORN_RING], horn_k: 0, broken: 0, flashes: 0, decided: 0, stamp: vec![0; veh_cap], chain: Vec::with_capacity(64), off: OFF_AT_START,
            ask_de: [NONE; ASK_CAP], ask_s: [0.0; ASK_CAP], ask_t: [-100.0; ASK_CAP], ask_since: [0.0; ASK_CAP], ask_id: [0; ASK_CAP], ask_next: 1,
            ask_live: -100.0, asks: 0, yields: 0, yield_asked: 0,
        }
    }

    /// Make decision `d` for agent `who` from its inputs: the rules' answer, or the network's where one is on for it
    pub fn decide(&mut self, d: usize, who: u32, x: &[f32; N_IN], y: &mut [f32; N_OUT]) {
        self.decided += 1;
        match d {
            D_HELD => held_rules(x, y),
            D_YIELD => yield_rules(x, y),
            _ => *y = [0.0; N_OUT],
        }
        if self.rec_on {
            if self.rec.is_empty() {
                self.rec = vec![0.0; REC_CAP * REC_W];
            }
            let at = (self.rec_n as usize % REC_CAP) * REC_W;
            let r = &mut self.rec[at..at + REC_W];
            r[0] = d as f32;
            r[1] = who as f32;
            r[2..2 + N_IN].copy_from_slice(x);
            r[2 + N_IN..].copy_from_slice(y);
            self.rec_n = self.rec_n.wrapping_add(1);
        }
        if self.on[d] && self.nets[d].len() == NET_LEN {
            let mut z = [0.0f32; N_OUT];
            net_eval(&self.nets[d], x, &mut z);
            self.agree[d][1] += 1;
            if same(d, y, &z) {
                self.agree[d][0] += 1;
            }
            *y = z;
        }
    }

    /// whether a horn here may sound now: none sounded within earshot just before
    pub fn quiet(&self, x: f32, y: f32, now: f32) -> bool {
        !self.horns.iter().any(|h| now - h[2] < HORN_GAP && (h[0] - x) * (h[0] - x) + (h[1] - y) * (h[1] - y) < EAR_R * EAR_R)
    }
    /// a horn sounded here now
    pub fn heard(&mut self, x: f32, y: f32, now: f32) {
        self.horns[self.horn_k] = [x, y, now];
        self.horn_k = (self.horn_k + 1) % HORN_RING;
    }
}

/// The rules of D_HELD. Inputs: 0 how long it has been held, in its own patience (held_in: wait_s), up to 4; 1 its
/// boldness; 2 what it drives (an okada 1, a trotro 0.75, a car or pickup 0.5, a lorry or bus 0.25); 3 what holds it:
/// right behind it, something of the game's 1 or a vehicle stuck (pushing, or itself held so long) 0.5; further back in
/// a queue behind either 0.25; a plain queue 0 (only those right behind a stuck thing sound the horn as a rule, the bold
/// further back); 4 and 5 lanes its way
/// and the other way, by 4; 6 the way over the middle clear of anyone coming (1) or not; 7 and 8 the gap ahead and
/// behind in the lane beside, by 50 m (1 none); 9 metres to the road's end, by 100; 10 its kindness; 11 unused.
pub fn held_rules(x: &[f32; N_IN], y: &mut [f32; N_OUT]) {
    let (over, b, holder, lanes) = (x[0] * 4.0, x[1], x[3], x[4] * 4.0);
    // the horn: a tap once it counts itself held, two once that is half again as long, a long one after that; how far
    // up that it goes is its boldness (a quarter of drivers never sound it before they have waited three times their
    // patience, and only a third ever lean on it); at the back of a queue only the bold
    let horn = if holder >= 0.5 {
        if over > 2.4 - 0.8 * b && b >= 0.36 { H_LONG }
        else if over > 1.6 - 0.4 * b && b >= 0.28 { H_TWO }
        else if (over > 1.0 && b >= 0.22) || over > 3.0 { H_TAP }
        else { 0 }
    } else if holder > 0.0 && b > 0.45 && over > 1.5 {
        H_TWO
    } else if b > 0.6 && over > 2.5 {
        H_TAP
    } else {
        0
    };
    // going round: what is stuck, once it has waited its while (the bold sooner), and the queue behind it; a plain
    // queue only on a road of lanes to spare, and only long after
    let round = if holder > 0.0 { over > 1.0 - 0.5 * b } else { lanes >= 2.0 && over > 2.0 - b };
    y[0] = horn as f32;
    y[1] = if round { 1.0 } else { 0.0 };
    // over the middle: most of the lane over it at first, more the longer it waits, all of it for the bold, and after a
    // long wait a little of the far verge too (a lorry or bus on a road of 2.5 m lanes needs it to get by at all)
    y[2] = (0.75 + 0.5 * b + 0.15 * (over - 1.0).max(0.0)).min(1.2);
    // the gap it takes into another lane: the timid want a third more than usual, the bold take two thirds of it
    y[3] = 1.3 - 0.65 * b;
}

/// The rules of D_YIELD. Inputs: 0 its kindness; 1 its boldness; 2 its speed, by 15 m/s; 3 metres to where it would stop,
/// by 90; 4 how long the queue has asked, by 30 s; 5 what it drives (as D_HELD's input 2); 6 whether it can stop there
/// without braking hard (1) or not; 7 to 11 unused. The kind stop, more of them the longer the queue has waited, the bold
/// fewer: about four in ten at first, seven in ten after twenty seconds; and whoever stops flashes them through.
pub fn yield_rules(x: &[f32; N_IN], y: &mut [f32; N_OUT]) {
    let (kind, b, asked, can) = (x[0], x[1], x[4] * 30.0, x[6] > 0.5);
    let go = can && kind + 0.3 * (asked / 20.0).min(1.0) - 0.25 * b > 0.5;
    y[0] = if go { 1.0 } else { 0.0 };
    y[1] = y[0];
    y[2] = 0.0;
    y[3] = 0.0;
}

/// whether two answers to decision `d` are the same choice (the horn and the going round; the amounts may differ)
fn same(d: usize, a: &[f32; N_OUT], b: &[f32; N_OUT]) -> bool {
    match d {
        D_HELD => a[0].round() == b[0].round().clamp(0.0, 3.0) && (a[1] > 0.5) == (b[1] > 0.5),
        D_YIELD => (a[0] > 0.5) == (b[0] > 0.5),
        _ => true,
    }
}

/// the network: two hidden layers of N_HID with ReLU, a linear output
fn net_eval(w: &[f32], x: &[f32; N_IN], y: &mut [f32; N_OUT]) {
    let w = &w[..NET_LEN];
    let (w1, rest) = w.split_at(N_HID * N_IN);
    let (b1, rest) = rest.split_at(N_HID);
    let (w2, rest) = rest.split_at(N_HID * N_HID);
    let (b2, rest) = rest.split_at(N_HID);
    let (w3, b3) = rest.split_at(N_OUT * N_HID);
    let mut h1 = [0.0f32; N_HID];
    for (k, row) in w1.chunks_exact(N_IN).enumerate() {
        let mut s = b1[k];
        for (a, b) in row.iter().zip(x.iter()) {
            s += a * b;
        }
        h1[k] = s.max(0.0);
    }
    let mut h2 = [0.0f32; N_HID];
    for (k, row) in w2.chunks_exact(N_HID).enumerate() {
        let mut s = b2[k];
        for (a, b) in row.iter().zip(h1.iter()) {
            s += a * b;
        }
        h2[k] = s.max(0.0);
    }
    for (k, row) in w3.chunks_exact(N_HID).enumerate() {
        let mut s = b3[k];
        for (a, b) in row.iter().zip(h2.iter()) {
            s += a * b;
        }
        y[k] = s;
    }
}

/// look-dev: every vehicle flashes its lights every 2 s, in a build made with ACCRA_FLASH_ALL set
/// (`ACCRA_FLASH_ALL=1 npm run wasm -- sim`); folded away otherwise
pub const FLASH_ALL: bool = option_env!("ACCRA_FLASH_ALL").is_some();

/// Whether a driver who flashed its lights `since` seconds ago shows them lit now: two short flashes, as a driver
/// waving another through does (0.25 s on, 0.2 s off, 0.25 s on). Drawn by the vehicles' shader from the record's
/// flag word (out.rs: +0.25 on it; src/npc/materials.ts head lamps)
#[inline]
pub fn flashing(since: f32) -> bool {
    (0.0..0.25).contains(&since) || (0.45..0.7).contains(&since)
}

/// the voice a horn event carries (its two low bits the vehicle's kind, as the sound reads them: 0 a car's, 1 a
/// lorry's or bus's, 2 an okada's, 3 a trotro's; above them its pattern: H_TAP, H_TWO, H_LONG; 0 a tap as before)
#[inline]
pub fn horn_voice(kind_voice: f32, pattern: u8) -> f32 {
    kind_voice + 4.0 * pattern.saturating_sub(1) as f32
}

// ---- thinking, in the vehicles' step

use crate::game::OB_REC;
use crate::util::NONE;
use crate::veh::C_GIVE_WAY;
use crate::{M_BUS, M_MOTO, M_TROTRO, M_TRUCK};

/// how long a deadlock breaker's go lasts (s), and how long a choice to go round holds without being made again
const GO_S: f32 = 4.0;
const ROUND_S: f32 = 8.0;
/// how far the breaker follows who holds back whom
const CHAIN_MAX: usize = 48;

impl Sim {
    /// Vehicle `i` is held up (veh.rs, every half second while it is): the inputs of D_HELD, the decision, and what it
    /// does with it: the horn in the pattern chosen, once a pattern (a long one again now and then, the bold more
    /// often), and going round (veh.rs: over the middle round what the game has standing in its lane, into a gap in the
    /// next lane round a queue that is stuck)
    pub(crate) fn think_held(&mut self, i: usize) {
        if self.mind.off & 2 != 0 {
            return;
        }
        let now = self.t;
        let v = &self.v;
        let nat = v.nat[i];
        let b = bold(nat);
        // what holds it: the head of the chain of who holds back whom
        let mut h = i;
        for _ in 0..8 {
            if v.gheld[h] {
                break;
            }
            let n = v.by[h];
            if n == NONE || n as usize == i || !v.alive[n as usize] {
                break;
            }
            h = n as usize;
        }
        let stuck = v.gheld[h] || (h != i && (v.pushed[h] || v.jam[h] > 20.0));
        let first = h == i || v.by[i] == h as u32;
        let holder = if !stuck { 0.0 } else if !first { 0.25 } else if v.gheld[h] { 1.0 } else { 0.5 };
        let kind = v.kind[i];
        let drives = if kind == M_MOTO { 1.0 } else if kind == M_TROTRO { 0.75 } else if kind == M_TRUCK || kind == M_BUS { 0.25 } else { 0.5 };
        let (de, s, lane) = (v.de[i], v.s[i], v.lane[i]);
        let (lf, lb) = (self.g.lanes(de), self.g.lanes(de ^ 1));
        let len_e = self.g.elen[(de >> 1) as usize];
        let clear = lf == 1 && lb >= 1 && self.oncoming_clear(de, s, 40.0, v.v[i]);
        // the gaps in the lane beside, ahead and behind (the one towards the middle, else the one towards the kerb)
        let (mut ga, mut gb) = (1.0f32, 1.0f32);
        if lf >= 2 {
            let tl = if lane > 0 { lane - 1 } else { lane + 1 };
            let (front, back) = (s + v.len[i] * 0.5, s - v.len[i] * 0.5);
            let (mut j, mut guard) = (v.ahead[i], 0);
            while j != NONE && guard < 10 {
                let ju = j as usize;
                if v.lane[ju] == tl {
                    ga = ((v.s[ju] - v.len[ju] * 0.5 - front) / 50.0).clamp(0.0, 1.0);
                    break;
                }
                j = v.ahead[ju];
                guard += 1;
            }
            let (mut j, mut guard) = (v.behind[i], 0);
            while j != NONE && guard < 10 {
                let ju = j as usize;
                if v.lane[ju] == tl {
                    gb = ((back - v.s[ju] - v.len[ju] * 0.5) / 50.0).clamp(0.0, 1.0);
                    break;
                }
                j = v.behind[ju];
                guard += 1;
            }
        }
        let x = [
            (v.jam[i] / wait_s(nat)).min(4.0) * 0.25, b, drives, holder, lf as f32 * 0.25, lb as f32 * 0.25,
            if clear { 1.0 } else { 0.0 }, ga, gb, ((len_e - s) * 0.01).clamp(0.0, 1.0), kindness(nat), 0.0,
        ];
        let mut y = [0.0f32; N_OUT];
        self.mind.decide(D_HELD, i as u32, &x, &mut y);
        // the horn
        let pattern = y[0].round().clamp(0.0, 3.0) as u8;
        let (px, py) = (self.v.x[i], self.v.y[i]);
        if pattern > self.v.horn_s[i] && self.mind.quiet(px, py, now) {
            self.v.horn_s[i] = pattern;
            self.v.honk_t[i] = now + 5.0 + 8.0 * (1.0 - b);
            self.honk_as(i, pattern);
        } else if pattern == H_LONG && self.v.horn_s[i] == H_LONG && b > 0.4 && now > self.v.honk_t[i] && self.mind.quiet(px, py, now) {
            self.v.honk_t[i] = now + 6.0 + 10.0 * (1.0 - b);
            self.honk_as(i, H_LONG);
        }
        // going round
        if y[1] > 0.5 {
            self.v.round_t[i] = now + ROUND_S;
            self.v.round_k[i] = y[2].clamp(0.5, 1.2);
            self.v.gap_k[i] = y[3].clamp(0.4, 1.6);
        }
        // turning round (Kobina, 7 Nov 2026: "they sometimes drive away when something is blocking them but we need to
        // make that decision making more robust"): what holds the queue is something of the game's it cannot go round
        // (across its lane and what room there is beside it, every other lane its way blocked too), and it has waited
        // half again its patience at the front, twice it further back; then, with nobody coming close the other way, it
        // turns round and goes another way, and those choosing their way behind avoid the road (veh.rs turn_round)
        if y[1] > 0.5 && self.v.gheld[h] && self.v.ut[i] >= 1.0 && x[0] * 4.0 > if first { 1.5 } else { 2.0 }
            && self.blocked_across(h) && self.oncoming_clear(self.v.de[i], self.v.s[i], 20.0, 0.0)
        {
            self.turn_round(i);
        }
    }

    /// Whether what of the game's holds vehicle `h` blocks its road across: it cannot go round it from its lane even
    /// past the carriageway's edge, and every other lane its way has it (or something else of the game's) in it too
    pub(crate) fn blocked_across(&mut self, h: usize) -> bool {
        match self.game_round(h, 1.2, true, false) {
            crate::game::Round::Blocked(_) => {}
            // (a way round only where its path moved across by it clears what is there: veh.rs)
            crate::game::Round::Pass(d, gap) => {
                if self.game_ahead_at(h, gap.max(0.0) + self.v.len[h] + 12.0, self.v.pull[h] + d).is_none() {
                    return false;
                }
            }
            crate::game::Round::Clear => return false,
        }
        let (de, lane) = (self.v.de[h], self.v.lane[h]);
        let reach = self.v.len[h] + 25.0;
        (0..self.g.lanes(de)).all(|tl| tl == lane || self.game_blocks_lane(h, tl, reach, self.v.len[h] * 0.5 + 4.0))
    }

    /// Whether something of the game's is in lane `tl` of vehicle `i`'s road from `behind` metres behind its middle to
    /// `ahead` in front: a lane it must not change into (the street's vehicles in the lane were all a lane change looked
    /// at, and one that had gone round the player's car pulled back in beside it and stood across it)
    pub(crate) fn game_blocks_lane(&self, i: usize, tl: u8, ahead: f32, behind: f32) -> bool {
        if self.gm.n == 0 {
            return false;
        }
        let v = &self.v;
        let (de, s) = (v.de[i], v.s[i]);
        let a = self.g.at_de(de, s);
        let (tx, ty) = (a.tx, a.ty);
        let (rx, ry) = (ty, -tx);
        let base = self.g.lane_at(de, tl, s);
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if (o[2] - v.z[i]).abs() > 2.5 {
                continue;
            }
            let along = (o[0] - v.x[i]) * tx + (o[1] - v.y[i]) * ty;
            let lat = (o[0] - a.x) * rx + (o[1] - a.y) * ry;
            let (c, sn) = (o[3] * tx + o[4] * ty, o[3] * ty - o[4] * tx);
            let (ol, ow) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
            if along > -(behind + ol) && along < ahead + ol && (lat - base).abs() < ow + v.wid[i] * 0.5 + 0.4 {
                return true;
            }
        }
        false
    }

    /// Vehicle `i` waits to go round something of the game's stuck in its lane on a road of one lane each way, or is
    /// going round it: it asks those coming the other way to let it through, stopping `far` metres ahead of its
    /// middle (the far end of what is stuck) and some room beyond. Asked again each step it waits; an ask is shared
    /// by the queue behind it (the same way, about the same place)
    pub(crate) fn ask_through(&mut self, i: usize, far: f32) {
        if self.mind.off & 4 != 0 {
            return;
        }
        let now = self.t;
        let de = self.v.de[i];
        let od = de ^ 1;
        let len = self.g.elen[(de >> 1) as usize];
        let at = len - (self.v.s[i] + far + YIELD_ROOM);
        if at < 4.0 {
            return;
        }
        let m = &mut self.mind;
        let mut slot = ASK_CAP;
        for k in 0..ASK_CAP {
            if m.ask_de[k] == od && now - m.ask_t[k] < ASK_LIFE && (m.ask_s[k] - at).abs() < 20.0 {
                // (the queue's later ones ask for the same place: the nearest stop to them is kept)
                m.ask_s[k] = m.ask_s[k].min(at);
                m.ask_t[k] = now;
                m.ask_live = now + ASK_LIFE;
                return;
            }
            if slot == ASK_CAP && now - m.ask_t[k] >= ASK_LIFE {
                slot = k;
            }
        }
        if slot == ASK_CAP {
            return;
        }
        m.ask_de[slot] = od;
        m.ask_s[slot] = at;
        m.ask_t[slot] = now;
        m.ask_since[slot] = now;
        m.ask_id[slot] = m.ask_next;
        m.ask_next = m.ask_next.wrapping_add(1).max(1);
        m.ask_live = now + ASK_LIFE;
        m.asks += 1;
    }

    /// For vehicle `i` coming the other way: whether it stops to let a queue through, and if so how far its front is
    /// from where it stops (veh.rs holds it there). Each driver decides once an ask, when it is the first coming to it;
    /// once stopped it waits while the queue still asks, YIELD_MAX at most, flashing its lights every few seconds.
    pub(crate) fn yield_hold(&mut self, i: usize, front: f32, vel: f32) -> Option<f32> {
        let now = self.t;
        let k = self.v.yield_k[i];
        if k != 0 {
            let a = (k - 1) as usize;
            if now - self.mind.ask_t[a] < ASK_LIFE && now - self.v.yield_t[i] < YIELD_MAX {
                if let Some(gap) = self.ask_gap(i, a, front) {
                    if gap > -1.0 {
                        if now - self.v.flash_t[i] > 3.0 {
                            self.v.flash_t[i] = now;
                            self.mind.flashes += 1;
                        }
                        return Some(gap.max(0.0));
                    }
                }
            }
            self.v.yield_k[i] = 0;
            return None;
        }
        if now > self.mind.ask_live || (self.step_no as usize + i) % 5 != 0 {
            return None;
        }
        for a in 0..ASK_CAP {
            let m = &self.mind;
            if now - m.ask_t[a] >= ASK_LIFE || m.ask_id[a] == self.v.ask_seen[i] {
                continue;
            }
            let Some(gap) = self.ask_gap(i, a, front) else { continue };
            if !(2.0..90.0).contains(&gap) {
                continue;
            }
            // (only the first coming to it: one behind another stops behind it anyway)
            let ad = m.ask_de[a];
            let first = if ad == self.v.de[i] { self.v.ahead[i] } else { self.de_tail[ad as usize] };
            if first != NONE && first as usize != i && self.v.s[first as usize] + self.v.len[first as usize] * 0.5 < m.ask_s[a] {
                continue;
            }
            self.v.ask_seen[i] = m.ask_id[a];
            let nat = self.v.nat[i];
            let kind = self.v.kind[i];
            let drives = if kind == M_MOTO { 1.0 } else if kind == M_TROTRO { 0.75 } else if kind == M_TRUCK || kind == M_BUS { 0.25 } else { 0.5 };
            let can = vel * vel / (2.0 * 2.5) < gap - 1.0;
            let x = [
                kindness(nat), bold(nat), (vel / 15.0).min(1.0), gap / 90.0, ((now - m.ask_since[a]) / 30.0).min(1.0), drives,
                if can { 1.0 } else { 0.0 }, 0.0, 0.0, 0.0, 0.0, 0.0,
            ];
            let mut y = [0.0f32; N_OUT];
            self.mind.yield_asked += 1;
            self.mind.decide(D_YIELD, i as u32, &x, &mut y);
            if y[0] > 0.5 && can {
                self.v.yield_k[i] = a as u8 + 1;
                self.v.yield_t[i] = now;
                if y[1] > 0.5 {
                    self.v.flash_t[i] = now;
                    self.mind.flashes += 1;
                }
                self.mind.yields += 1;
                return Some(gap);
            }
            return None;
        }
        None
    }

    /// How far vehicle `i`'s front is from where ask `a` asks it to stop: on its own road, or on the road it goes on to
    /// next (roads are cut into short pieces, and one coming onto the piece with the ask was too close to stop); None
    /// where the ask is on neither, or not in its lane (the one lane of a road of one lane its way)
    fn ask_gap(&self, i: usize, a: usize, front: f32) -> Option<f32> {
        let (de, nd) = (self.v.de[i], self.v.next_de[i]);
        let ad = self.mind.ask_de[a];
        if ad == de {
            (self.v.lane[i] == 0 && self.g.lanes(de) == 1).then(|| self.mind.ask_s[a] - front)
        } else if nd != NONE && ad == nd {
            (self.v.next_lane[i] == 0 && self.g.lanes(nd) == 1).then(|| self.g.elen[(de >> 1) as usize] - front + self.mind.ask_s[a])
        } else {
            None
        }
    }

    /// How far ahead of vehicle `i`'s middle the far end of something of the game's standing in its lane is, within
    /// 40 m (what it would go round), if there is one
    pub(crate) fn game_far_end(&self, i: usize) -> Option<f32> {
        let v = &self.v;
        let (de, s) = (v.de[i], v.s[i]);
        let a = self.g.at_de(de, s);
        let (tx, ty) = (a.tx, a.ty);
        let (rx, ry) = (ty, -tx);
        let base = self.g.lane_at(de, v.lane[i], s) + v.shift[i] + v.pull[i];
        let mut best: Option<f32> = None;
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if o[7].abs() + o[8].abs() > 0.7 || (o[2] - v.z[i]).abs() > 2.5 {
                continue;
            }
            let ahead = (o[0] - v.x[i]) * tx + (o[1] - v.y[i]) * ty;
            let (c, sn) = (o[3] * tx + o[4] * ty, o[3] * ty - o[4] * tx);
            let (along, across) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
            let lat = (o[0] - a.x) * rx + (o[1] - a.y) * ry;
            if ahead + along < 0.0 || ahead - along > 40.0 || (lat - base).abs() > across + v.wid[i] * 0.5 + 0.5 {
                continue;
            }
            if best.is_none_or(|b| ahead + along < b) {
                best = Some(ahead + along);
            }
        }
        best
    }

    /// Once a second: deadlocks found and broken. From each vehicle getting nowhere the chain of who holds back whom
    /// (veh.rs `by`) is followed, each vehicle walked once; a chain that comes back on itself is a deadlock, and one in
    /// it waiting on another in its way, the one nearest its junction, is given the go for a few seconds (veh.rs
    /// `breaking`: first where two are in each other's way, creeping through what gap there is). The one it waited on
    /// flashes its lights: go.
    pub(crate) fn break_deadlocks(&mut self) {
        if self.mind.off & 1 != 0 {
            return;
        }
        let mark = self.step_no;
        let mut chain = core::mem::take(&mut self.mind.chain);
        for i in 0..self.v.hi {
            if !self.v.alive[i] || self.mind.stamp[i] == mark || self.v.jam[i] < 3.0 {
                continue;
            }
            chain.clear();
            let mut j = i;
            loop {
                if self.mind.stamp[j] == mark {
                    if let Some(at) = chain.iter().position(|&c| c as usize == j) {
                        self.break_loop(&chain[at..]);
                    }
                    break;
                }
                self.mind.stamp[j] = mark;
                if chain.len() >= CHAIN_MAX {
                    break;
                }
                chain.push(j as u32);
                let n = self.v.by[j];
                if n == NONE || !self.v.alive[n as usize] || self.v.jam[n as usize] < 3.0 {
                    break;
                }
                j = n as usize;
            }
        }
        self.mind.chain = chain;
    }

    fn break_loop(&mut self, ring: &[u32]) {
        let now = self.t;
        let v = &self.v;
        // (already being broken: let it work)
        if ring.iter().any(|&m| now < v.go_t[m as usize]) {
            return;
        }
        // (the go is only first place where two are in each other's way: a loop with nobody waiting on that is left to
        // each one's patience)
        let mut best = NONE as usize;
        let mut best_d = f32::MAX;
        for &m in ring {
            let m = m as usize;
            if v.why[m] != C_GIVE_WAY {
                continue;
            }
            let to_end = self.g.elen[(v.de[m] >> 1) as usize] - v.s[m];
            if to_end < best_d {
                best_d = to_end;
                best = m;
            }
        }
        if best == NONE as usize {
            return;
        }
        let other = v.by[best];
        self.v.go_t[best] = now + GO_S;
        if other != NONE {
            self.v.flash_t[other as usize] = now;
            self.mind.flashes += 1;
        }
        self.mind.broken += 1;
    }
}

// ---- the host's calls

use crate::Sim;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
impl Sim {
    /// Set a trained network for decision `d` (NET_LEN weights) and whether it makes the decision; empty weights take it
    /// away. Returns whether it was taken.
    pub fn mind_net(&mut self, d: usize, w: &[f32], on: bool) -> bool {
        if d >= N_DEC {
            return false;
        }
        if w.is_empty() {
            self.mind.nets[d] = Vec::new();
            self.mind.on[d] = false;
            return true;
        }
        if w.len() != NET_LEN {
            return false;
        }
        self.mind.nets[d] = w.to_vec();
        self.mind.on[d] = on;
        true
    }
    /// how often the network for decision `d` chose as the rules would have, and how many choices it made
    pub fn mind_agree(&self, d: usize) -> Vec<u32> {
        if d >= N_DEC { return vec![0, 0] }
        self.mind.agree[d].to_vec()
    }
    /// recording of decisions for training on or off; the ring (REC_CAP records of REC_W floats), how many were
    /// written in all (the newest at (n - 1) % REC_CAP)
    pub fn mind_record(&mut self, on: bool) { self.mind.rec_on = on }
    pub fn mind_rec_ptr(&self) -> *const f32 { self.mind.rec.as_ptr() }
    pub fn mind_rec_n(&self) -> u32 { self.mind.rec_n }
    /// deadlocks broken and decisions made since the start
    pub fn mind_broken(&self) -> u32 { self.mind.broken }
    pub fn mind_decided(&self) -> u32 { self.mind.decided }
    pub fn mind_flashes(&self) -> u32 { self.mind.flashes }
    /// asks to be let through posted, and drivers who stopped to let a queue through, since the start
    pub fn mind_asks(&self) -> u32 { self.mind.asks }
    pub fn mind_yields(&self) -> u32 { self.mind.yields }
    pub fn mind_yield_asked(&self) -> u32 { self.mind.yield_asked }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn boldness_centres_on_three_tenths() {
        let (mut s, mut bold_ones) = (0.0f32, 0);
        for k in 0..20000u32 {
            let b = bold(nature(hash32(k), false, false));
            s += b;
            if b > 0.6 { bold_ones += 1 }
        }
        let mean = s / 20000.0;
        assert!((mean - 0.33).abs() < 0.04, "mean boldness {mean}");
        assert!(bold_ones > 1000 && bold_ones < 2400, "{bold_ones} bold of 20000");
    }

    #[test]
    fn most_let_a_long_queue_through_and_some_a_short_one() {
        let share = |asked: f32| {
            let mut n = 0;
            for k in 0..20000u32 {
                let nat = nature(hash32(k), false, false);
                let mut x = [0.0f32; N_IN];
                x[0] = kindness(nat);
                x[1] = bold(nat);
                x[4] = asked / 30.0;
                x[6] = 1.0;
                let mut y = [0.0; N_OUT];
                yield_rules(&x, &mut y);
                if y[0] > 0.5 { n += 1 }
            }
            n as f32 / 20000.0
        };
        let (now, later) = (share(0.0), share(20.0));
        assert!((0.3..0.5).contains(&now), "at first {now}");
        assert!((0.6..0.8).contains(&later), "after 20 s {later}");
    }

    #[test]
    fn a_network_of_zeros_says_nothing() {
        let w = vec![0.0f32; NET_LEN];
        let mut y = [9.0; N_OUT];
        net_eval(&w, &[0.5; N_IN], &mut y);
        assert_eq!(y, [0.0; N_OUT]);
    }

    #[test]
    fn a_network_can_copy_the_rules_output() {
        // b3 alone sets the outputs
        let mut w = vec![0.0f32; NET_LEN];
        w[NET_LEN - N_OUT..].copy_from_slice(&[3.0, 1.0, 0.7, 1.0]);
        let mut y = [0.0; N_OUT];
        net_eval(&w, &[0.1; N_IN], &mut y);
        assert_eq!(y, [3.0, 1.0, 0.7, 1.0]);
    }
}

/// for the native checks (examples/mindcheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// going round the game's obstacle: the move across its lane it wants and the gap (game.rs game_round)
    pub fn veh_game_round(&self, i: usize) -> Option<(f32, f32)> {
        if i >= self.v.hi || !self.v.alive[i] {
            return None;
        }
        let decided = self.t < self.v.round_t[i];
        match self.game_round(i, if decided { self.v.round_k[i] } else { 0.75 }, decided, true) {
            crate::game::Round::Pass(d, gap) => Some((d, gap)),
            _ => None,
        }
    }
    /// what game_round says for vehicle i (Clear, Pass, Blocked), as its mind has it now
    pub fn veh_round(&self, i: usize) -> crate::game::Round {
        let decided = self.t < self.v.round_t[i];
        self.game_round(i, if decided { self.v.round_k[i] } else { 0.75 }, decided, true)
    }
    /// how far its turning round has got (1: not turning)
    pub fn veh_turning(&self, i: usize) -> f32 { self.v.ut[i] }
    /// the game's obstacle ahead along its path within `reach`: the gap and its speed (game.rs game_ahead), and the
    /// path's lateral offsets at 1.5 m steps (veh.rs shift_at)
    pub fn veh_game_ahead(&mut self, i: usize, reach: f32) -> (Option<(f32, f32)>, [f32; 6]) {
        let r = self.game_ahead(i, reach);
        (r, core::array::from_fn(|k| self.shift_at(i, 1.5 * (k + 1) as f32)))
    }
    /// parts of the mind off (Brain::off), for an A/B on one build
    pub fn mind_off(&mut self, bits: u32) { self.mind.off = bits }
    /// why game_round says no for vehicle i: a line per obstacle (the same tests, in order)
    pub fn veh_round_why(&self, i: usize) -> String {
        let v = &self.v;
        let (de, s, lane, wid, hl, vel) = (v.de[i], v.s[i], v.lane[i], v.wid[i], v.len[i] * 0.5, v.v[i]);
        let e = (de >> 1) as usize;
        let share = if self.t < v.round_t[i] { v.round_k[i] } else { 0.75 };
        let a = self.g.at_de(de, s);
        let (tx, ty) = (a.tx, a.ty);
        let (rx, ry) = (ty, -tx);
        let base = self.g.lane_at(de, lane, s) + v.shift[i] + v.pull[i];
        let lw = self.g.lane_w(e);
        let left_room = (lw * 0.5 - wid * 0.5 - 0.1).max(0.0) + lw * share;
        let mut out = String::new();
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            let (dx, dy) = (o[0] - v.x[i], o[1] - v.y[i]);
            let ahead = dx * tx + dy * ty;
            let (c, sn) = (o[3] * tx + o[4] * ty, o[3] * ty - o[4] * tx);
            let (along, across) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
            let gap = ahead - along - hl;
            let lat = (o[0] - a.x) * rx + (o[1] - a.y) * ry;
            let need = lat - across - wid * 0.5 - 0.5 - base;
            out += &format!("gap {gap:.1} lat {lat:.2} base {base:.2} across {across:.2} need {need:.2} left_room {left_room:.2} share {share:.2} clear {} ",
                self.oncoming_clear(de, s, gap + hl * 4.0 + 12.0, vel));
        }
        out
    }
    /// the road's lane width and half width where vehicle i is
    pub fn veh_lane_w(&self, i: usize) -> (f32, f32) { let e = (self.v.de[i] >> 1) as usize; (self.g.lane_w(e), self.g.ehw[e]) }
    /// its mind: nature, horn so far, seconds left of its choice to go round, its lane change's length (m), held by
    /// the game, its turn side, the lane change's progress (1 none), what it holds for
    pub fn veh_mind(&self, i: usize) -> (u32, u8, f32, f32, bool, i8, f32, u8) {
        let v = &self.v;
        (v.nat[i], v.horn_s[i], v.round_t[i] - self.t, v.lc_len[i], v.gheld[i], v.side[i], v.lc_p[i], v.why[i])
    }
    /// whether the way over the middle is clear of anyone coming for `ahead` metres
    pub fn veh_oncoming_clear(&self, i: usize, ahead: f32) -> bool { self.oncoming_clear(self.v.de[i], self.v.s[i], ahead, self.v.v[i]) }
}
