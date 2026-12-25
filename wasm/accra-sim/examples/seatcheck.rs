//! Somebody walks a line past bars and beach sets: are the tables ahead of them taken before they get there, evenly, and
//! does nobody sit down out of nothing in front of them? (hawk.rs spawn_stands, share_out)
//!   node tools/trade/beach/crowdlists.mjs lists.bin 16 280 '8860,-5290;8990,-5262'
//!   cargo run --release --example seatcheck -- traffic.raw lists.bin [people at stands] [speed m/s] [LATE=seconds the first list comes late]
//! JUMP=<seconds>: the lists are places jumped to one after another (crowdlists.mjs ... jumps), each stood at that long
//! Prints a line a second: tables with somebody and people at them within 40 m ahead, within 40 m behind, 40 to 64 m
//! ahead; those with a seller near and how many of them have theirs (the distances less where fewer people go round, as
//! share_out has them). Fails when somebody came to a table in view closer than 45 m, more are there than may be, or over the walk the tables ahead are taken less than half as often as those behind.
use accra_clips::{rows, seat, Store};
use accra_sim::Sim;
use std::collections::{BTreeMap, BTreeSet};

const F: usize = 47;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let b = std::fs::read(&args[2]).expect("lists.bin");
    let f: Vec<f32> = b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
    let arg = |k: usize, d: f32| args.get(k).and_then(|v| v.parse().ok()).unwrap_or(d);
    let (most, speed) = (arg(3, 260.0), arg(4, 3.0));
    let env = |k: &str, d: f32| std::env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d);
    let (late, quiet, jump) = (env("LATE", 0.0), std::env::var("QUIET").is_ok(), env("JUMP", 0.0));
    let mut lists = Vec::new();
    let mut o = 1;
    for _ in 0..f[0] as usize {
        let n = f[o + 4] as usize * F;
        lists.push(([f[o], f[o + 1], f[o + 2], f[o + 3]], f[o + 5..o + 5 + n].to_vec()));
        o += 5 + n;
    }
    let cfg = [0.0, 900.0, 320.0 + most, 280.0, 0.0, 3.0, 256.0, 48.0, 8.0, 0.0, 2500.0, 400.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 14.0, 45.0, 280.0, most, 14.0];
    let sizes = [4.45, 1.7, 0.31, 0.0, 1.0f32];
    let models: Vec<f32> = (0..8).flat_map(|_| sizes).collect();
    // (the clips as the page has them, and the legs of those who sit: sitcheck.rs)
    let st = Store::read(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/clips.bin")).unwrap()).unwrap();
    let lay = rows::layout(&st, 7, false);
    let clips: Vec<f32> = lay.table.iter().flat_map(|k| [k[0], k[1], k[2]]).collect();
    let table: Vec<f32> = lay.table.iter().zip(&st.clips).flat_map(|(k, c)| [k[0], k[1], k[2], k[3], c.flags as f32, c.legs as f32]).collect();
    let mut legs = vec![st.poses.len() as f32];
    legs.extend(st.poses.iter().flat_map(|p| [p.ground as u32 as f32, p.narrow as u32 as f32, p.from, (!p.ground && p.feet[0].down != p.feet[1].down) as u32 as f32]));
    legs.extend(st.heads.iter().map(|h| seat::middle(h)[1]));
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let mut sim = Sim::new(&data, &cfg, &models, &clips, &variants, 12345);
    assert!(sim.ok(), "not a lane graph");
    sim.set_clips(&table, &legs, (lay.rows + lay.legs) as f32);
    unsafe {
        std::slice::from_raw_parts_mut(sim.kz_ptr(), sim.n_parking()).fill(0.0);
        std::slice::from_raw_parts_mut(sim.wz_ptr(), sim.n_wander()).fill(5.0);
        std::slice::from_raw_parts_mut(sim.sz_ptr(), sim.n_spots()).fill(5.0);
        std::slice::from_raw_parts_mut(sim.bz_ptr(), sim.n_bird_spots()).fill(0.0);
    }
    let dt = 0.05f32;
    let near = (most / 260.0).sqrt().clamp(0.55, 1.1);
    let (mut t, mut faults) = (0.0f32, 0);
    let (mut sum, mut lines) = ([0.0f32; 4], 0.0f32);
    let mut had: BTreeSet<u32> = BTreeSet::new();
    let mut known: BTreeSet<u32> = BTreeSet::new();
    for i in 0..lists.len() {
        let (at, d) = &lists[i];
        let [x0, y0, dx, dy] = *at;
        if (i == 0 || jump > 0.0) && late > 0.0 {
            // (a jump to the place, and the list later than the page's first look at it)
            for _ in 0..(late / dt) as usize {
                sim.step(dt, t, x0, y0, 7.0, 0.0, 0.0, dx, dy, -0.05, 0.55, 2.0, 0.0);
                t += dt;
            }
        }
        sim.set_stands(d);
        let fresh: BTreeSet<u32> = d.chunks_exact(F).map(|q| q[0] as u32).filter(|k| !known.contains(k)).collect();
        known = d.chunks_exact(F).map(|q| q[0] as u32).collect();
        let steps = if jump > 0.0 { jump / dt } else { 20.0 / speed / dt } as usize;
        for k in 0..steps {
            let s = if jump > 0.0 { 0.0 } else { k as f32 * dt * speed };
            let (x, y) = (x0 + dx * s, y0 + dy * s);
            sim.step(dt, t, x, y, 7.0, 0.0, 0.0, dx, dy, -0.05, 0.55, 2.0, 0.0);
            t += dt;
            let mut n: BTreeMap<u32, u32> = BTreeMap::new();
            for (key, _, _) in sim.stall_people() { *n.entry(key).or_default() += 1 }
            for q in d.chunks_exact(F) {
                let (key, ex, ey) = (q[0] as u32, q[1] - x, q[2] - y);
                let far = ex.hypot(ey);
                if n.contains_key(&key) && !had.contains(&key) && !fresh.contains(&key) && q[8] < 0.0 && far < 45.0 * near && (far < 29.5 || (ex * dx + ey * dy) / far > 0.62) && t > 5.0 + late && jump == 0.0 {
                    println!("  {t:.1} s: somebody came to a table {far:.0} m away in view");
                    faults += 1;
                }
            }
            had = n.keys().copied().collect();
            if k % 20 == 0 {
                let seats = |r0: f32, r1: f32, ahead: bool| {
                    let (mut all, mut used, mut people) = (0, 0, 0);
                    for q in d.chunks_exact(F) {
                        let (ex, ey) = (q[1] - x, q[2] - y);
                        let (far, front) = (ex.hypot(ey), ex * dx + ey * dy > 0.0);
                        if q[8] < 0.0 && !(4000.0..5000.0).contains(&q[23]) && far >= r0 && far < r1 && front == ahead {
                            all += 1;
                            if let Some(c) = n.get(&(q[0] as u32)) { used += 1; people += c }
                        }
                    }
                    (all, used, people)
                };
                let (a, bh, c) = (seats(0.0, 40.0 * near, true), seats(0.0, 40.0 * near, false), seats(40.0 * near, 64.0 * near, true));
                let sellers = d.chunks_exact(F).filter(|q| q[8] >= 0.0 && (q[1] - x).hypot(q[2] - y) < 64.0 * near);
                let (s_all, s_there) = sellers.fold((0, 0), |z, q| (z.0 + 1, z.1 + n.contains_key(&(q[0] as u32)) as u32));
                let there = sim.at_stands();
                if !quiet {
                    println!("{t:5.1} s  ahead {:3} of {:3} tables, {:3} people   behind {:3} of {:3}, {:3}   40-64 m ahead {:3} of {:3}, {:3}   sellers {s_there} of {s_all}   at stands {}", a.1, a.0, a.2, bh.1, bh.0, bh.2, c.1, c.0, c.2, there.0);
                }
                if there.0 > most as usize { faults += 1; println!("  too many: {}", there.0) }
                let share = |q: (i32, i32, u32)| if q.0 > 0 { q.1 as f32 / q.0 as f32 } else { 0.0 };
                for (z, q) in sum.iter_mut().zip([share(a), share(bh), share(c), if s_all > 0 { s_there as f32 / s_all as f32 } else { 1.0 }]) { *z += q }
                lines += 1.0;
            }
        }
    }
    let p = |k: usize| 100.0 * sum[k] / lines;
    println!("tables taken: {:.0}% ahead, {:.0}% behind, {:.0}% 40 to 64 m ahead; sellers there {:.0}%; faults {faults}", p(0), p(1), p(2), p(3));
    if faults > 0 || p(0) < p(1) * 0.5 { std::process::exit(1) }
}
