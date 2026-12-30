//! Who sits how (Kobina, 24 Dec 2026: "the sitting pose at the beach is only one, please get some more"). The page says what
//! a person at a stand sits on (Stand::sits: how high it is, whether it has a back, the table before it: wasm/accra-trade
//! `crowd`), and here each gets one of the seated motions that fits them and it (accra-clips store.rs WHO, ON), another than
//! anybody's near them, a pair of legs that go with it and with what they wear, and is set down on it: the feet on the floor,
//! the hips on the seat. Asked once, when the person comes; nothing of it runs in a step.
use crate::hawk::{A_DANCE, K_NEAR};
use crate::ped::*;
use crate::util::{hash32, unit};
use crate::{Sim, N_CLIP};
use accra_clips::seat;
use accra_clips::store::*;

/// numbers a person's seat: how high it is over their feet (m; 0: they have none; below 0: one sat on with the legs up, a mat,
/// a lounger), the room their shoulders have before
/// its back (m, behind where the hip joints are set; 0: it has none; below 0: that much, and it has arms), the top of the table before them over their feet (0: none) and how far off its edge is (m)
pub type Seat = [f32; 4];

/// how far over the hip joints a table's top may be from where the hands were laid (m, seat.rs TABLE), and how far off its edge
const TABLE_OFF: f32 = 0.04;
const REACH: (f32, f32) = (0.22, 0.47);
/// a leg over the other needs this much between the seat and the table (m), where the table is as near as this
const CROSSED: f32 = 0.335;
const CROSSED_AT: f32 = 0.55;
/// of those at a table where drinks are, how many have theirs in the hand; of all, how many a phone
const GLASS: f32 = 0.3;
const PHONE: f32 = 0.13;
/// what a motion weighs beside the others: with the hands on the table that is there, for the old alone, seldom, telling
/// and laughing among company
const AT: f32 = 3.0;
const OLD: f32 = 4.0;
const FEW: f32 = 0.15;
const TOLD: f32 = 2.5;

/// somebody seated, for the checks (examples/sitcheck.rs)
#[derive(Clone, Copy, Debug)]
pub struct Sitter { pub clip: u8, pub x: f32, pub y: f32, pub size: f32, /** over their floor: the seat, the hip joints */ pub seat: f32, pub hips: f32, /** the seat has arms */ pub arms: bool, /** how far off the edge of the table before it is, 9: none */ pub table: f32 }

impl crate::hawk::Stand {
    /// one of its places (0 the seller's), the floor under it
    fn place(&self, k: usize) -> ([f32; 2], f32) {
        if k == 0 { (self.seller, self.z + self.floor) } else { (self.cust[k - 1], self.z + self.feet[k - 1]) }
    }
}

impl Sim {
    pub fn sitters(&self) -> Vec<Sitter> {
        let p = &self.p;
        (0..p.hi).filter(|&i| p.alive[i] && p.kind[i] == K_STALL && self.clip_is[p.clip[i] as usize].0 & F_SEATED != 0).map(|i| {
            let s = &self.hk.stands[p.spot[i] as usize];
            // (the nearest of the stand's own places)
            let (sn, c) = s.yaw.sin_cos();
            let far = |k: usize| { let q = s.place(k).0; (s.x + q[0] * c + q[1] * sn - p.x[i]).hypot(s.y + q[0] * sn - q[1] * c - p.y[i]) };
            let k = (0..=s.nc as usize).min_by(|&a, &b| far(a).total_cmp(&far(b))).unwrap();
            let v = p.variant[i] as usize;
            let mid = self.mids[(self.var_row[v] / self.rows).round() as usize];
            Sitter { clip: p.clip[i], x: p.x[i], y: p.y[i], size: p.scale[i], seat: s.sits[k][0], hips: p.z[i] + mid * p.scale[i] - s.place(k).1, arms: s.sits[k][1] < 0.0, table: if s.sits[k][2] > 0.0 { s.sits[k][3] } else { 9.0 } }
        }).collect()
    }
    /// whether the pack has anybody seated (Quality.barLife 0 has none)
    pub(crate) fn seated(&self) -> bool {
        self.clip_is.iter().any(|c| c.0 & F_SEATED != 0)
    }

    /// The motion and the legs of person `i` (dressed, placed, not yet in a clip) on `s`, and their height with it: None where
    /// none fits, which leaves them as they are. `floor`: under their feet. `drinks`: there is one to hold. `company`: they
    /// are not alone there
    pub(crate) fn sit_down(&mut self, i: usize, s: &Seat, floor: f32, seed: u32, drinks: bool, company: bool) -> Option<u8> {
        let p = &self.p;
        let v = p.variant[i] as usize;
        let (woman, old, size) = (self.var_f[v] != 0, p.traits[i] & T_OLD != 0, p.scale[i].max(0.4));
        let skirt = self.var_kind[v] & (VK_DRESS | VK_SKIRT) != 0;
        let lift = if self.hum { self.slot[v].lift } else { 0.0 };
        let on_top = s[0] < 0.0;
        let (room, arms) = (s[1].abs(), s[1] < 0.0);
        // (in the person's own size, over the sole)
        let high = (s[0] - lift) / size;
        let step = seat::step_of(high);
        let over = if s[2] > 0.0 && (REACH.0..REACH.1).contains(&s[3]) { (s[2] - s[0]) / size - seat::UNDER } else { -1.0 };
        let table = seat::TABLE.map(|t| (over - t).abs() < TABLE_OFF);
        let crossed = s[2] <= 0.0 || s[3] > CROSSED_AT || s[2] - s[0] > CROSSED;
        let fits = |q: &seat::Pose| (q.narrow || !skirt) && if on_top { q.ground } else { !q.ground && (crossed || q.feet[1].down) };
        let legs = self.sits.iter().enumerate().fold(0u32, |m, (k, q)| if fits(q) { m | 1 << k } else { m });
        let roll = unit(hash32(seed ^ 0x51D0));
        let has = if drinks && roll < GLASS { F_SIPS } else if roll > 1.0 - PHONE { F_PROP } else { 0 };
        let music = self.hk.stands.iter().any(|q| (q.x - p.x[i]).abs() + (q.y - p.y[i]).abs() < 24.0 && q.act[..q.nc as usize].iter().any(|a| (*a / 1000.0) as u32 == A_DANCE));
        // (what those round them do: not again)
        let mut near = [false; N_CLIP];
        for j in 0..p.hi {
            if j != i && p.alive[j] && matches!(p.kind[j], K_STALL | K_BOARD) && (p.x[j] - p.x[i]).powi(2) + (p.y[j] - p.y[i]).powi(2) < K_NEAR * K_NEAR {
                near[p.clip[j] as usize] = true;
            }
        }
        let weigh = |k: usize, twice: bool, has: u16| -> f32 {
            let (is, with) = self.clip_is[k];
            if is & F_SEATED == 0 || with & legs == 0 || near[k] && !twice || arms && is & F_HANGS != 0 || p.kind[i] == K_BOARD && (with & WIDE != 0 || is >> ON & 3 != AT_TABLE && reach(is) > 0.5) {
                return 0.0;
            }
            let who = is >> WHO & 3;
            if who == 1 && woman || who == 2 && !woman || who == 3 && !old {
                return 0.0;
            }
            // (with something in the hand: those who have it, and they no other)
            if is & F_BUSY != 0 || has != 0 {
                return if is & F_BUSY != 0 && is & has != 0 { 1.0 } else { 0.0 };
            }
            if s[2] > 0.0 && is >> ON & 3 != AT_TABLE && s[3] < reach(is) {
                return 0.0;
            }
            let w = match is >> ON & 3 {
                AT_TABLE => if table[(is & F_LOW != 0) as usize] { AT } else { return 0.0 },
                ON_GROUND => if on_top { 1.0 } else { return 0.0 },
                1 if room == 0.0 => return 0.0,
                _ => if on_top { return 0.0 } else { 1.0 },
            };
            if is & F_MUSIC != 0 && !music || with & WITH != 0 && !company {
                return 0.0;
            }
            w * if who == 3 { OLD } else { 1.0 } * if is & F_FEW != 0 { FEW } else { 1.0 } * if with & WITH != 0 { TOLD } else { 1.0 }
        };
        let pick = |twice: bool, has: u16| {
            let all: f32 = (0..N_CLIP).map(|k| weigh(k, twice, has)).sum();
            let mut at = unit(hash32(seed ^ 0x51D1)) * all;
            (all > 0.0).then(|| {
                let mut last = 0;
                for k in 0..N_CLIP {
                    let w = weigh(k, twice, has);
                    if w > 0.0 {
                        last = k;
                        if at < w { break }
                        at -= w;
                    }
                }
                last
            })
        };
        // (the one beside them drinks or is on the phone the same way: they have nothing in their hands)
        let k = pick(false, has).or_else(|| pick(false, 0)).or_else(|| pick(true, 0))?;
        // the legs: one of those that go with it
        let with = self.clip_is[k].1 & legs;
        let mut nth = hash32(seed ^ 0x51D2) % with.count_ones();
        let pose = (0..32).find(|b| with >> b & 1 != 0 && { nth = nth.wrapping_sub(1); nth == u32::MAX }).unwrap_or(0) as usize;
        let q = &self.sits[pose];
        let mid = self.mids.get((self.var_row[v] / self.rows).round() as usize).copied().unwrap_or(0.95);
        // (the feet on the floor, their soles' lift given back by out.rs; from a seat too high for them the feet hang)
        let top = seat::LOW + seat::STEP * (seat::HEIGHTS - 1) as f32;
        let hip = if on_top { -s[0] / size + seat::joints(q, 0) } else if high > top { high + seat::UNDER } else { seat::joints(q, step) };
        let legs = seat::row(&self.sits, pose, step) as u16;
        let lean = self.clip_is[k].0;
        let p = &mut self.p;
        p.z[i] = floor + (hip - mid) * size;
        if room > 0.0 {
            // (one who leans back sits further forward: the shoulders come to the seat's back, not through it)
            let on = (seat::BEHIND[(lean >> LEANS) as usize] * size - room).max(0.0);
            let (sn, c) = p.h[i].sin_cos();
            p.x[i] += sn * on;
            p.y[i] -= c * on;
        }
        p.legs[i] = legs;
        Some(k as u8)
    }
}
