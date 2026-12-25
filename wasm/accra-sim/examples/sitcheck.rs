//! Who sits how at the bars and the market's stools (sit.rs), on the page's own stands: does everybody marked to sit have a
//! seat, a motion that fits them and it, their hips on it, and no neighbour alike? And do those with company look at one
//! another (gaze.rs): how much of the time, and is the head, turned as the picture turns it, really facing the other?
//!   node tools/trade/beach/crowdlists.mjs lists.bin 16 280 '8860,-5290;4418,-2331' jumps
//!   gunzip -c public/data/v1/traffic.bin > traffic.raw
//!   cargo run --release --example sitcheck -- traffic.raw lists.bin ../../public/data/v1/npc
use accra_clips::{look, math::*, rows, seat, store::*};
use accra_sim::Sim;
use std::collections::BTreeMap;

const F: usize = 47;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (data, lists) = (std::fs::read(&a[1]).unwrap(), std::fs::read(&a[2]).unwrap());
    let f: Vec<f32> = lists.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
    let st = Store::read(&std::fs::read(format!("{}/clips.bin", a[3])).unwrap()).unwrap();
    let names: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{}/clips.json", a[3])).unwrap()).unwrap();
    let hum: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{}/humans/index.json", a[3])).unwrap()).unwrap();
    let name = |k: usize| names["clips"][k]["name"].as_str().unwrap().to_string();
    let lay = rows::layout(&st, 7, false);
    let all = (lay.rows + lay.legs) as f32;
    let table: Vec<f32> = lay.table.iter().zip(&st.clips).flat_map(|(k, c)| [k[0], k[1], k[2], k[3], c.flags as f32, c.legs as f32]).collect();
    let mut seats = vec![st.poses.len() as f32];
    seats.extend(st.poses.iter().flat_map(|p| [p.ground as u32 as f32, p.narrow as u32 as f32, p.from, (!p.ground && p.feet[0].down != p.feet[1].down) as u32 as f32]));
    seats.extend(st.heads.iter().map(|h| seat::middle(h)[1]));
    // (sixteen slots, as the page's outfit window has them: a body each, some in skirts)
    let bodies: Vec<&serde_json::Value> = hum["bodies"].as_object().unwrap().values().collect();
    let mut slots = Vec::new();
    for k in 0..16 {
        let b = bodies[k % bodies.len()];
        let n = |q: &str| b[q].as_f64().unwrap_or(0.0) as f32;
        let woman = b["female"].as_bool().unwrap_or(false);
        slots.extend([1.0, n("age"), woman as u32 as f32, n("walk"), n("stride"), n("skel") * all, 0.0, if woman && k % 2 == 0 { 64.0 } else { 0.0 } + 2.0 * (k % 3 == 0) as u32 as f32, 1.0]);
        slots.extend([0.0, 1.0, 2.0, 3.0, -1.0, -1.0, -1.0, -1.0, 0.01]);
    }
    let looks = look::all(&st, 7);
    let clips: Vec<f32> = lay.table.iter().flat_map(|k| [k[0], k[1], k[2]]).collect();
    let cfg = [0.0, 900.0, 580.0, 280.0, 0.0, 3.0, 256.0, 48.0, 8.0, 0.0, 2500.0, 400.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 14.0, 45.0, 280.0, 260.0, 14.0];
    let models: Vec<f32> = (0..8).flat_map(|_| [4.45, 1.7, 0.31, 0.0, 1.0f32]).collect();
    let mut faults = 0;
    let mut o = 1;
    for _ in 0..f[0] as usize {
        let ([x, y, dx, dy], n) = ([f[o], f[o + 1], f[o + 2], f[o + 3]], f[o + 4] as usize * F);
        let d = &f[o + 5..o + 5 + n];
        o += 5 + n;
        let mut sim = Sim::new(&data, &cfg, &models, &clips, &[0.0; 96], 777);
        assert!(sim.ok(), "not a lane graph");
        sim.set_clips(&table, &seats, all);
        sim.set_looks(&looks);
        sim.set_slots(1.0, &slots);
        unsafe {
            std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
            std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(5.0);
            std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(5.0);
            std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
        }
        sim.set_stands(d);
        for k in 0..200 {
            sim.step(0.05, k as f32 * 0.05, x, y, 7.0, 0.0, 0.0, dx, dy, -0.05, 0.55, 2.0, 0.0);
        }
        let (mut meant, mut seatless) = (0, 0);
        for q in d.chunks_exact(F) {
            for c in 0..5 {
                let sits = if c == 0 { q[8] == 1.0 } else { c <= q[9] as usize && (1000.0..3000.0).contains(&q[22 + c]) };
                if sits { meant += 1; if q[27 + c * 4] == 0.0 { seatless += 1; println!("  no seat: stand {} place {c}", q[0]); } }
            }
        }
        let who = sim.sitters();
        let mut by: BTreeMap<String, u32> = BTreeMap::new();
        for w in &who { *by.entry(name(w.clip as usize)).or_default() += 1 }
        let (mut alike, mut off) = (0, 0.0f32);
        for (i, a) in who.iter().enumerate() {
            if who[..i].iter().any(|b| b.clip == a.clip && (a.x - b.x).hypot(a.y - b.y) < 1.6) { alike += 1 }
            // (their hip joints over the seat they were given)
            if a.seat > 0.0 { off = off.max((a.hips - a.seat - seat::UNDER * a.size).abs()) }
        }
        // (an arm that hangs beside the seat goes through a chair's own)
        let armed = who.iter().filter(|w| w.arms).count();
        let through = who.iter().filter(|w| w.arms && st.clips[w.clip as usize].flags & F_HANGS != 0).count();
        let at = who.iter().filter(|w| w.table < 0.6).count();
        let into = who.iter().filter(|w| { let is = st.clips[w.clip as usize].flags; is >> ON & 3 != AT_TABLE && w.table < reach(is) }).count();
        println!("at {x:.0}, {y:.0}: {} stands, {meant} places to sit, {seatless} without a seat; {} sit, {} alike beside one another, hips off the seat by {:.1} cm at most; {armed} on chairs with arms, {through} with an arm through them; {at} close at a table, {into} leaning into it\n  {:?}",
            d.len() / F, who.len(), alike, off * 100.0, by);
        // ---- company, two minutes of it, ten times a second
        let (mut n, mut looking, mut both, mut held, mut worst, mut sum, mut fast, mut told) = (0u32, 0u32, 0u32, 0u32, 0.0f32, 0.0f64, 0.0f32, 0u32);
        let mut quick = String::new();
        let mut before: BTreeMap<usize, V> = BTreeMap::new();
        let mut since: BTreeMap<usize, (V, u32)> = BTreeMap::new();
        let (mut l, mut rot, mut pos) = (Local::default(), [[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
        // (what it costs a step: the same street with nobody looking up, and with them, in turns)
        let mut took = [0.0f64; 2];
        for _ in 0..12 {
            for on in 0..2 {
                sim.set_looks(if on == 1 { &looks } else { &[] });
                let t = std::time::Instant::now();
                for _ in 0..400 { sim.step(0.05, 10.0, x, y, 7.0, 0.0, 0.0, dx, dy, -0.05, 0.55, 2.0, 0.0); }
                took[on] += t.elapsed().as_secs_f64() / 4800.0 * 1e6;
            }
        }
        for k in 0..2400 {
            sim.step(0.05, 10.0 + k as f32 * 0.05, x, y, 7.0, 0.0, 0.0, dx, dy, -0.05, 0.55, 2.0, 0.0);
            let who = sim.lookers();
            for w in &who {
                n += 1;
                if k == 0 && st.clips[w.clip as usize].legs & WITH != 0 { told += 1 }
                if w.w > 0.5 { looking += 1; if !w.free { held += 1 } }
                // (the head as the shader has it: turned by the three angles in the rest pose, then by the motion)
                st.pose(&st.clips[w.clip as usize], w.u, &mut l);
                fk(&l, &st.heads[0], &st.heads[0], &mut rot, &mut pos);
                let ((sy, cy), (sp, cp)) = (w.turn[0].sin_cos(), w.turn[1].sin_cos());
                let f = qv(rot[4], [cp * sy, -sp, cp * cy]);
                if let Some(q) = before.insert(w.who, f) { let v = len(cross(q, f)).asin() / 0.05; if v > fast { fast = v; quick = name(w.clip as usize) } }
                // (once they have looked at the same one for a second)
                let Some(to) = w.to else { since.remove(&w.who); continue };
                let q = since.entry(w.who).or_insert((to, k));
                if len(sub(q.0, to)) > 0.3 { *q = (to, k) }
                if k - q.1 < 24 || w.w < 0.8 { continue }
                let off = dot(f, mul(to, 1.0 / len(to))).clamp(-1.0, 1.0).acos().to_degrees();
                both += 1;
                sum += off as f64;
                worst = worst.max(off);
            }
        }
        println!("  company: {} of them, {told} telling or laughing; looking at somebody {:.0}% of the time, off by {:.0} degrees on average ({:.0} at worst), {:.1}% of it with a hand at the face, the head at {:.1} rad/s at most ({quick}); a step of the street {:.1} us, {:.1} without",
            n / 2400, 100.0 * looking as f32 / n.max(1) as f32, sum / both.max(1) as f64, worst, 100.0 * held as f32 / looking.max(1) as f32, fast, took[1], took[0]);
        // ---- the list of stands changed over and over as the player goes about, near and far: does each place still know who
        // is at it?
        let (half, mut wrong) = (d.len() / F / 2 * F, 0);
        for k in 0..240 {
            sim.set_stands(match k % 4 { 0 => d, 1 => &d[..half], 2 => &d[half..], _ => &d[half / 2 / F * F..half / 2 / F * F + half] });
            let (a, b) = if k % 7 == 3 { (900.0, -700.0) } else { ((k % 5) as f32 * 9.0, (k % 3) as f32 * -8.0) };
            for j in 0..20 { sim.step(0.05, (k * 20 + j) as f32 * 0.05, x + a, y + b, 7.0, 0.0, 0.0, dy, dx, -0.05, 0.55, 2.0, 0.0) ; }
            wrong += sim.places_wrong();
        }
        println!("  {wrong} places wrong about who is there after 240 changes of the list");
        if seatless > 0 || off > 0.03 || through + into > 0 || wrong > 0 { faults += 1 }
    }
    if faults > 0 { std::process::exit(1) }
}
