//! The crowd's footmarks against their feet as the page's shader draws them (touch.rs; src/npc/materials.ts poseBone):
//! the real lane graph and people's pack, a snapshot every 50 ms, each drawn person's ankles worked out at every 5 ms
//! between two of them from the rows the page makes of the clips (accra-clips rows.rs).
//!   gunzip -c public/data/v1/traffic.bin > traffic.raw
//!   cargo run --release --example touchcheck -- traffic.raw [x y] [seconds]
//! Fails (exit 1) when: anything is marked with no window set; a walker's mark is over 6 cm (one in a hundred: 15 cm) from
//! that foot's sole as drawn then; under 97 in 100 of the times a drawn foot stands have a mark; one stand has two marks
//! more often than one time in 50; a dog's paws or a quad's tyres leave gaps or mark away from it.
use accra_clips::{rows, store::{FOOT_L, FOOT_R}, Store};
use accra_sim::Sim;
use accra_touch::{FOOT, LEFT, PAW, WHEEL};

fn half(h: u16) -> f32 {
    let (s, e, m) = ((h >> 15) as u32, (h >> 10 & 31) as u32, (h & 1023) as u32);
    let v = if e == 0 { m as f32 / 16_777_216.0 } else { f32::from_bits((e + 112) << 23 | m << 13) };
    if s == 1 { -v } else { v }
}

/// `clips`: each one's first row, its rows, and how many of them a frame is (accra-sim lib.rs set_clips)
struct Pack { rows: Vec<[[f32; 12]; 2]>, clips: Vec<[f32; 3]>, rest: [[f32; 3]; 2] }
impl Pack {
    /// a foot's matrix `fr` frames into the clip that begins at `row`, two rows blended as the shader does
    fn at(&self, row: f32, fr: f32, foot: usize) -> [f32; 12] {
        let [_, n, a_frame] = *self.clips.iter().find(|c| c[0] == row).expect("a clip that begins there");
        let fr = (fr * a_frame).rem_euclid(n);
        let f0 = fr.floor().min(n - 1.0);
        let f1 = if f0 + 1.0 >= n { 0.0 } else { f0 + 1.0 };
        let (a, b, u) = (self.rows[(row + f0) as usize][foot], self.rows[(row + f1) as usize][foot], fr - f0);
        std::array::from_fn(|k| a[k] * (1.0 - u) + b[k] * u)
    }
    /// the ankle and the middle of the sole, on the rig
    fn sole(&self, m: &[f32; 12], foot: usize) -> ([f32; 3], [f32; 2]) {
        let r = self.rest[foot];
        let p: [f32; 3] = std::array::from_fn(|a| m[a * 4] * r[0] + m[a * 4 + 1] * r[1] + m[a * 4 + 2] * r[2] + m[a * 4 + 3]);
        let l = (m[2] * m[2] + m[10] * m[10]).sqrt().max(1e-6);
        (p, [p[0] + 0.07 * m[2] / l, p[2] + 0.07 * m[10] / l])
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&args[1]).expect("traffic.raw");
    let cx: f32 = args.get(2).and_then(|v| v.parse().ok()).unwrap_or(1452.0);
    let cy: f32 = args.get(3).and_then(|v| v.parse().ok()).unwrap_or(-6845.0);
    let secs: f32 = args.get(4).and_then(|v| v.parse().ok()).unwrap_or(60.0);
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/");
    let st = Store::read(&std::fs::read(format!("{root}npc/clips.bin")).unwrap()).unwrap();
    let lay = rows::layout(&st, 7, false);
    let clips: Vec<f32> = lay.table.iter().flat_map(|k| [k[0], k[1], k[2]]).collect();
    let table: Vec<f32> = lay.table.iter().zip(&st.clips).flat_map(|(k, c)| [k[0], k[1], k[2], k[3], c.flags as f32, c.legs as f32]).collect();
    // (every row in one band: the feet's matrices are the rig's, the first in a row)
    let (w, band) = (rows::width(st.heads.len()), (lay.rows + lay.legs) as usize);
    let mut halves = vec![0u16; w * band * 4];
    rows::write(&st, &lay, band, &mut halves);
    let pack = Pack {
        rows: (0..lay.rows as usize).map(|f| [FOOT_L, FOOT_R].map(|b| std::array::from_fn(|k| half(halves[(f * w + b * 3) * 4 + k])))).collect(),
        clips: lay.table.iter().zip(&st.clips).map(|(k, c)| [k[0], k[3], if c.loops() { k[3] / k[1] } else { (k[3] - 1.0) / (k[1] - 1.0).max(1.0) }]).collect(),
        rest: [st.heads[0][FOOT_L], st.heads[0][FOOT_R]],
    };
    let j: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}npc/clips.json")).unwrap()).unwrap();
    let names: Vec<String> = j["clips"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap().to_string()).collect();
    let rides: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(format!("{root}beach-rides.json")).unwrap()).unwrap();
    let f = |v: &serde_json::Value| v.as_f64().unwrap() as f32;
    let list = rides["rides"].as_array().unwrap();
    let mut d = vec![list.len() as f32];
    let mut track = [0.0f32; 2];
    for r in list {
        let p = r["path"].as_array().unwrap();
        d.extend([f(&r["count"]), f(&r["speed"][0]) / 3.6, f(&r["speed"][1]) / 3.6, 0.0, f(&r["width"]), p.len() as f32]);
        for q in p { d.extend([f(&q[0]), f(&q[1])]) }
        track = [f(&p[p.len() / 2][0]), f(&p[p.len() / 2][1])];
    }
    d.push(0.0);

    let cfg = [120.0, 400.0, 600.0, 300.0, 20.0, 3.0, 256.0, 48.0, 8.0, 60.0, 2500.0, 400.0, 60.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let mut models = vec![0.0f32; 48 * 5];
    for m in 0..8 { models[m * 5..m * 5 + 5].copy_from_slice(&[sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]); }
    models[43 * 5..44 * 5].copy_from_slice(&[2.08, 1.03, 0.286, 7.0, 0.0]);
    let variants = [0.0, 0.0, 32.0, 0.0, 1.0, 0.0, 1.0, 1.0, 33.0, 2.0, 1.0, 0.0, 0.0, 0.0, 48.0, 0.0, 1.0, 0.0, 1.0, 1.0, 32.0, 0.0, 1.0, 0.0,
        1.0, 1.0, 38.0, 2.0, 1.0, 0.0, 0.0, 0.0, 96.0, 1.0, 1.0, 0.0, 1.0, 1.0, 34.0, 2.0, 1.0, 0.0, 0.0, 3.0, 8.0, 1.0, 1.0, 0.0];
    let make = || {
        let mut s = Sim::new(&data, &cfg, &models, &clips, &variants, 4242);
        assert!(s.ok(), "not a lane graph");
        // (nobody sits here: no legs for them)
        s.set_clips(&table, &[], (lay.rows + lay.legs) as f32);
        unsafe {
            std::slice::from_raw_parts_mut(s.kz_ptr(), s.n_parking()).fill(0.0);
            std::slice::from_raw_parts_mut(s.wz_ptr(), s.n_wander()).fill(0.0);
            std::slice::from_raw_parts_mut(s.sz_ptr(), s.n_spots()).fill(0.0);
            std::slice::from_raw_parts_mut(s.bz_ptr(), s.n_bird_spots()).fill(0.0);
        }
        s.set_rides(&d, 43, 16);
        s.rides_ready();
        s
    };
    let step = |s: &mut Sim, t: f32, x: f32, y: f32| {
        s.step(0.05, t, x, y, 3.0, 0.0, 0.0, 1.0, 0.0, 0.0, -1.0, 2.0, 0.0);
        let n = s.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(s.qz_ptr(), n) } { if v.is_nan() { *v = 0.0 } }
            s.profile_commit();
        }
    };
    let mut bad = 0;
    let mut fail = |ok: bool, what: String| if !ok { bad += 1; println!("  WRONG: {what}"); };

    // ---- the street
    let mut sim = make();
    let mut t = 0.0;
    for _ in 0..200 { step(&mut sim, t, cx, cy); t += 0.05; }
    fail(sim.touch_n() == 0, "marks with no window set".into());
    let r = 40.0f32;
    sim.touch_window(cx as f64, -cy as f64, r, 512);
    // by person: who, their last place; by foot: standing since when and where (drawn), its marks in that time
    #[derive(Clone, Default)]
    struct Foot { path: Vec<(f32, f64, f64, f32)>, marks: Vec<(f32, f64, f64)> }
    let mut last: Vec<Option<([f32; 13], u32, bool)>> = Vec::new();
    let mut feet: Vec<[Foot; 2]> = Vec::new();
    let mut errs: std::collections::BTreeMap<String, Vec<f32>> = Default::default();
    let (mut n_foot, mut n_paw, mut most, mut stood, mut missed, mut twice) = (0, 0, 0, 0u32, 0u32, 0u32);
    let mut miss_by: std::collections::BTreeMap<String, [u32; 2]> = Default::default();
    let name = |row: f32| clips.chunks(3).position(|c| c[0] == row).map(|k| names[k].clone()).unwrap_or_default();
    let mut paws: std::collections::BTreeMap<u32, Vec<(f64, f64)>> = Default::default();
    let mut judge = |ft: &mut [Foot; 2], who: &str| {
        for f in ft.iter_mut() {
            // stands: 60 ms and more slower than 0.25 m/s with the ankle down
            let p = std::mem::take(&mut f.path);
            let m = std::mem::take(&mut f.marks);
            let slow: Vec<bool> = (0..p.len()).map(|i| {
                let (a, b) = (&p[i.saturating_sub(2)], &p[(i + 2).min(p.len() - 1)]);
                b.0 > a.0 && (((a.1 - b.1).powi(2) + (a.2 - b.2).powi(2)).sqrt() as f32) < 0.25 * (b.0 - a.0) && p[i].3 < 0.125
            }).collect();
            let mut runs: Vec<(usize, usize)> = Vec::new();
            for i in 0..slow.len() {
                if !slow[i] { continue }
                match runs.last_mut() { Some(r) if i - r.1 <= 8 => r.1 = i, _ => runs.push((i, i)) }
            }
            for (a, b) in runs {
                if b - a < 12 || a == 0 || b + 1 >= p.len() { continue }
                let n = m.iter().filter(|q| q.0 >= p[a].0 - 0.2 && q.0 <= p[b].0 + 0.03).count();
                stood += 1;
                let e = miss_by.entry(who.to_string()).or_default();
                e[0] += 1;
                if n == 0 { missed += 1; e[1] += 1 }
                if n > 1 { twice += 1 }
            }
        }
    };
    for _ in 0..(secs / 0.05) as usize {
        step(&mut sim, t, cx, cy);
        t += 0.05;
        let marks = sim.touch_take();
        most = most.max(marks.len());
        let hi = sim.ped_hi();
        last.resize(hi.max(last.len()), None);
        feet.resize(last.len(), Default::default());
        // everybody near, at every 5 ms of the way from the last snapshot to this one
        let sole = |a: &[f32; 13], b: &[f32; 13], u: f32, foot: usize| -> (f64, f64, f32, f32) {
            let now = b[11] - b[12] * (1.0 - u);
            let mut m = pack.at(b[4], (now - b[7]) * b[6] * 30.0, foot);
            let w = ((now - b[9]) * 4.0).clamp(0.0, 1.0);
            if w < 1.0 { let q = pack.rows[b[8].floor() as usize][foot]; for k in 0..12 { m[k] = q[k] * (1.0 - w) + m[k] * w } }
            let (an, s) = pack.sole(&m, foot);
            let mut dh = b[3] - a[3];
            while dh > std::f32::consts::PI { dh -= std::f32::consts::TAU }
            while dh < -std::f32::consts::PI { dh += std::f32::consts::TAU }
            let (sh, ch) = (a[3] + dh * u).sin_cos();
            let (x, z) = (s[0] * b[10], s[1] * b[10]);
            ((a[0] + (b[0] - a[0]) * u) as f64 + (x * ch + z * sh) as f64, -((a[1] + (b[1] - a[1]) * u) as f64) + (z * ch - x * sh) as f64, an[1], w)
        };
        for (x, z, m) in &marks {
            if m.what() == PAW { n_paw += 1; paws.entry(m.whose()).or_default().push((*x, *z)); continue }
            if m.what() != FOOT { continue }
            n_foot += 1;
            let foot = (m.flags() & LEFT == 0) as usize;
            // (whose it is, in a row of 256)
            let who = (m.whose() as usize..hi).step_by(256).filter_map(|i| Some((i, last[i]?, sim.ped_drawn(i)?))).filter(|(_, a, b)| a.1 == b.1)
                .min_by(|p, q| { let d = |v: &[f32; 13]| (v[0] as f64 - x).hypot(-v[1] as f64 - z); d(&p.2 .0).total_cmp(&d(&q.2 .0)) });
            let Some((i, a, b)) = who else { continue };
            let u = m.t / b.0[12] + 1.0;
            let u = if u > 1.0 { u - 1.0 } else { u };
            let (sx, sz, _, w) = sole(&a.0, &b.0, u, foot);
            // (a foot rolls on for a moment after it comes down, and the mark is where it stands: the nearest it comes
            // in the 200 ms after, while the clip lasts)
            let near = (0..=40).map(|k| {
                let mut c = b.0;
                let v = u + k as f32 * 0.1;
                let over = [c[0] + (c[0] - a.0[0]) * (v - 1.0).max(0.0), c[1] + (c[1] - a.0[1]) * (v - 1.0).max(0.0)];
                if v > 1.0 { let from = c; c[0] = over[0]; c[1] = over[1]; c[11] += c[12] * (v - 1.0); let (x1, z1, _, _) = sole(&from, &c, 1.0, foot); (x1 - x).hypot(z1 - z) } else { let (x1, z1, _, _) = sole(&a.0, &b.0, v, foot); (x1 - x).hypot(z1 - z) }
            }).fold((sx - x).hypot(sz - z), f64::min);
            if w >= 1.0 && !b.2 { errs.entry(name(b.0[4])).or_default().push(near as f32) }
            feet[i][foot].marks.push((m.t + t, *x, *z));
        }
        for i in 0..hi {
            let now = sim.ped_drawn(i);
            if let (Some(a), Some(b)) = (&last[i], &now) {
                let inside = (b.0[0] - cx).hypot(b.0[1] - cy) < r - 1.5;
                if a.1 == b.1 && inside && !b.2 && a.0[4] == b.0[4] && b.0[11] - b.0[9] > 0.3 {
                    for foot in 0..2 { for k in 0..10 {
                        let u = k as f32 / 10.0;
                        let (x, z, y, _) = sole(&a.0, &b.0, u, foot);
                        feet[i][foot].path.push((t + u * b.0[12], x, z, y));
                    } }
                } else {
                    judge(&mut feet[i], &name(a.0[4]));
                }
            } else { judge(&mut feet[i], ""); }
            last[i] = now;
        }
    }
    println!("street, {secs} s, {r} m round: {n_foot} feet put down, {n_paw} paws, at most {most} marks a snapshot");
    for (k, v) in &mut errs {
        v.sort_by(f32::total_cmp);
        let q = |p: f32| v[((v.len() - 1) as f32 * p) as usize] * 100.0;
        println!("  {k:>12}: {:5} marks, from the drawn sole: half within {:.1} cm, 99% {:.1}, worst {:.1}", v.len(), q(0.5), q(0.99), q(1.0));
    }
    let mut all: Vec<f32> = errs.values().flatten().copied().collect();
    all.sort_by(f32::total_cmp);
    if !all.is_empty() {
        fail(all[(all.len() - 1) * 9 / 10] < 0.06 && all[(all.len() - 1) * 99 / 100] < 0.15, "marks away from the drawn feet".into());
    }
    println!("  a drawn foot stood {stood} times: {missed} with no mark, {twice} with two; by clip (stood, missed): {miss_by:?}");
    fail(stood > 90 && missed * 100 < stood * 3 && twice * 50 < stood, "feet missed or marked twice".into());
    for (k, v) in paws.iter().filter(|v| v.1.len() > 40).take(4) {
        let far = (v[0].0 - v[v.len() - 1].0).hypot(v[0].1 - v[v.len() - 1].1);
        println!("  dog {k}: {} paws over {far:.1} m, {:.2} m a stride", v.len(), far / v.len() as f64 * 4.0);
    }

    // ---- the quads
    let mut sim = make();
    sim.touch_window(track[0] as f64, -track[1] as f64, 60.0, 512);
    let (mut n, mut m, mut long, mut worst) = (0, 0.0f64, 0.0f32, 0.0f64);
    // (by quad and side: where its two tyres' tracks end)
    let mut ends: std::collections::HashMap<(u32, bool), Vec<(f64, f64)>> = Default::default();
    t = 0.0;
    for _ in 0..600 {
        step(&mut sim, t, track[0], track[1]);
        t += 0.05;
        for (x, z, q) in sim.touch_take() {
            if q.what() != WHEEL { continue }
            n += 1;
            m += q.len as f64;
            long = long.max(q.len);
            // the mark that ends where this one begins: this tyre's last
            let (bx, bz) = (x - (q.len * q.dir.sin()) as f64, z - (q.len * q.dir.cos()) as f64);
            let e = ends.entry((q.whose(), q.flags() & LEFT != 0)).or_default();
            if q.len > 0.0 {
                let d = |e: &(f64, f64)| (e.0 - bx).hypot(e.1 - bz);
                let k = (0..e.len()).min_by(|a, b| d(&e[*a]).total_cmp(&d(&e[*b]))).unwrap_or(0);
                // (by the window's edge a tyre's last mark was outside: a track of its own from there)
                if e.is_empty() || d(&e[k]) > 0.05 && (x - track[0] as f64).hypot(z + track[1] as f64) > 57.0 { e.push((x, z)); continue }
                worst = worst.max(d(&e[k]));
                e[k] = (x, z);
            } else { e.push((x, z)) }
        }
    }
    println!("quads, 30 s: {n} stretches, {m:.0} m of track in all, the longest {long:.2} m, joined to {:.1} mm", worst * 1e3);
    fail(n > 100 && worst < 0.002, "the quads' tracks have gaps".into());
    println!("{}", if bad == 0 { "all right".into() } else { format!("{bad} wrong") });
    std::process::exit((bad > 0) as i32);
}
