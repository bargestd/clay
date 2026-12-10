//! The street paths edited in the editor (src/edits.rs): each kind of edit laid over the real lane graph, what it
//! found, what it costs, and that the street fills again on the changed graph without a panic. Isolated: the lane graph
//! and the simulation only.
//!   gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
//!   cargo run --release --example pathcheck -- /tmp/traffic.raw [x y]
use accra_sim::Sim;
use std::time::Instant;

fn sim(data: &[u8]) -> Sim {
    let cfg = [700.0, 900.0, 600.0, 300.0, 300.0, 3.0, 256.0, 48.0, 8.0, 24.0, 2500.0, 400.0, 350.0, 1500.0, 800.0];
    let sizes = [4.45, 1.7, 0.31, 3.8, 1.64, 0.29, 4.6, 1.84, 0.365, 5.3, 1.8, 0.37, 5.0, 1.72, 0.33, 7.6, 2.4, 0.47, 12.8, 2.6, 0.5, 2.0, 0.8, 0.3];
    let models: Vec<f32> = (0..8).flat_map(|m| [sizes[m * 3], sizes[m * 3 + 1], sizes[m * 3 + 2], m as f32, 1.0]).collect();
    let mut clips = [0.0f32; 60];
    for k in 0..20 {
        clips[k * 3] = k as f32 * 40.0;
        clips[k * 3 + 1] = 32.0;
        clips[k * 3 + 2] = if k < 8 { 1.15 } else { 0.0 };
    }
    let variants = [0.0f32; 48];
    let s = Sim::new(data, &cfg, &models, &clips, &variants, 12345);
    assert!(s.ok(), "not a lane graph");
    s
}

fn run(s: &mut Sim, x: f32, y: f32, secs: f32) -> (usize, usize) {
    for k in 0..(secs / 0.05) as usize {
        let t = k as f32 * 0.05;
        s.step(0.05, t, x, y, 60.0, 0.0, 0.0, 0.0, 0.3, -0.95, 0.5, 60.0, 0.0);
        let n = s.profile_begin(4000);
        if n > 0 {
            for v in unsafe { std::slice::from_raw_parts_mut(s.qz_ptr(), n) } {
                if v.is_nan() { *v = 0.0 }
            }
            s.profile_commit();
        }
    }
    (s.vehicles(), s.people())
}

/// the sections in a paths_near answer: (section, first node, last node, lanes along, back, key, points)
struct Sec { e: usize, lf: f32, lb: f32, key: [f32; 6], pts: Vec<[f32; 2]>, sig: [f32; 2], len: f32 }
fn sections(out: &[f32]) -> Vec<Sec> {
    let n = out[0] as usize;
    let mut o = 1;
    let mut v = Vec::new();
    for _ in 0..n {
        let r = &out[o..];
        let nc = r[24] as usize;
        let np = r[25 + nc] as usize;
        let pts = (0..np).map(|k| [r[26 + nc + 3 * k], r[27 + nc + 3 * k]]).collect();
        v.push(Sec { e: r[0] as usize, lf: r[5], lb: r[6], key: [r[16], r[17], r[18], r[19], r[20], r[21]], pts, sig: [r[12], r[14]], len: r[23] });
        o += 26 + nc + 3 * np;
    }
    v
}

const NAN: f32 = f32::NAN;
const ALL: u32 = 31;

/// the drawn layers after the sections, spots, nodes and lights (pathgeom.rs): lanes (section, way, lane, edited, first
/// node), turns (section in, way, section out, way, not allowed), walks (section, side, nearest, farthest, edited),
/// crossings (kind, section, which, not allowed)
#[derive(Default)]
struct Geom { lanes: Vec<(usize, u32, u32, bool, [f32; 3])>, turns: Vec<(usize, u32, usize, u32, bool)>, walks: Vec<(usize, u32, f32, f32, bool)>, cross: Vec<(u32, usize, f32, bool)> }
fn geom(out: &[f32]) -> Geom {
    // (the ground's heights' places at the end, and how many: the worker's to fill)
    let nf = out[out.len() - 1] as usize;
    let out = &out[..out.len() - 1 - nf];
    let n = out[0] as usize;
    let mut o = 1;
    for _ in 0..n {
        let nc = out[o + 24] as usize;
        let np = out[o + 25 + nc] as usize;
        o += 26 + nc + 3 * np;
    }
    let ns = out[o] as usize;
    o += 1;
    for _ in 0..ns {
        o += 5 + out[o + 4] as usize;
    }
    o += 1 + 7 * out[o] as usize;
    o += 1 + out[o] as usize;
    let mut g = Geom::default();
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        let nn = out[o + 4] as usize;
        g.lanes.push((out[o] as usize, out[o + 1] as u32, out[o + 2] as u32, out[o + 3] > 0.5, [out[o + 5], out[o + 6], out[o + 7]]));
        let np = out[o + 5 + 3 * nn] as usize;
        o += 6 + 3 * nn + 3 * np;
    }
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        g.turns.push((out[o + 1] as usize, out[o + 2] as u32, out[o + 4] as usize, out[o + 5] as u32, out[o + 7] > 0.5));
        o += 9 + 3 * out[o + 8] as usize;
    }
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        g.walks.push((out[o] as usize, out[o + 1] as u32, out[o + 2], out[o + 3], out[o + 4] > 0.5));
        let nn = out[o + 5] as usize;
        let np = out[o + 6 + 6 * nn] as usize;
        o += 7 + 6 * nn + 6 * np;
    }
    let n = out[o] as usize;
    o += 1;
    for _ in 0..n {
        g.cross.push((out[o] as u32, out[o + 1] as usize, out[o + 2], out[o + 3] > 0.5));
        o += 10;
    }
    assert_eq!(o, out.len(), "the drawn layers do not add up");
    g
}
fn edge_rec(k: &[f32; 6], rev: f32, lf: f32, lb: f32, off: f32, mids: Option<&[[f32; 2]]>) -> Vec<f32> {
    let mut r = vec![2.0, k[0], k[1], k[2], k[3], k[4], k[5], rev, lf, lb, NAN, NAN, NAN, NAN, NAN, NAN, off, NAN, NAN, NAN, NAN, NAN, NAN, NAN, NAN];
    match mids {
        Some(m) => { r.push(m.len() as f32); for p in m { r.extend_from_slice(p); } }
        None => r.push(NAN),
    }
    r
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let data = std::fs::read(&a[1]).expect("traffic.raw");
    let (x, y): (f32, f32) = (a.get(2).and_then(|v| v.parse().ok()).unwrap_or(1452.0), a.get(3).and_then(|v| v.parse().ok()).unwrap_or(-7145.0));
    let t0 = Instant::now();
    let mut s = sim(&data);
    println!("lane graph read and built: {:.0} ms", t0.elapsed().as_secs_f64() * 1e3);
    let t = Instant::now();
    let near = s.paths_near(x, y, 300.0, 4000, ALL);
    let secs = sections(&near);
    println!("paths_near 300 m: {} sections, {} floats, {:.2} ms", secs.len(), near.len(), t.elapsed().as_secs_f64() * 1e3);
    let g0 = geom(&near);
    println!("   drawn: {} lanes, {} turns, {} walking bands, {} crossings ({} at corners, {} marked, {} anywhere)", g0.lanes.len(), g0.turns.len(), g0.walks.len(), g0.cross.len(),
        g0.cross.iter().filter(|c| c.0 == 0).count(), g0.cross.iter().filter(|c| c.0 == 1).count(), g0.cross.iter().filter(|c| c.0 == 2).count());
    let t = Instant::now();
    let bare = s.paths_near(x, y, 300.0, 4000, 0);
    println!("   (without the layers: {} floats, {:.2} ms)", bare.len(), t.elapsed().as_secs_f64() * 1e3);
    // the lines the editor draws, made from the answer kept (pathlines.rs): every line and what can be picked, every line
    // (a pick changed), the stop lines alone (their lights)
    let nf = near[near.len() - 1] as usize;
    s.paths_keep(&near[..near.len() - 1 - nf]);
    for (name, mode) in [("lines and picks", 0u32), ("lines", 1), ("stop lines", 2)] {
        let t = Instant::now();
        let mut out = Vec::new();
        for _ in 0..20 {
            out = s.paths_lines(&[], 127, mode);
        }
        let segs: f32 = out[2..2 + out[0] as usize].iter().sum();
        println!("paths_lines ({name}): {segs:.0} segments, {} floats, {:.3} ms", out.len(), t.elapsed().as_secs_f64() * 1e3 / 20.0);
    }
    let (v0, p0) = run(&mut s, x, y, 30.0);
    println!("as the city is, after 30 s: {v0} vehicles, {p0} people");

    // a two-way section of some length with a middle point, and a signalled one
    let two = secs.iter().find(|q| q.lf >= 1.0 && q.lb >= 1.0 && q.pts.len() >= 3 && q.len > 40.0).expect("a two-way section");
    let lit = secs.iter().find(|q| q.sig[0] >= 0.0);
    println!("picked section {} ({} points, {:.0} m, lanes {}/{})", two.e, two.pts.len(), two.len, two.lf, two.lb);

    // 1. lanes: 3 along, none back (one way); 2. its middle moved 3 m; 3. a node moved; 4. a new section from its middle
    // to 40 m off (splitting it); 5. another section taken out; 6. a walking spot added and linked
    let mid = two.pts[two.pts.len() / 2];
    let mut d = edge_rec(&two.key, 0.0, 3.0, 0.0, 0.0, None);
    let other = secs.iter().find(|q| q.e != two.e && q.lf >= 1.0 && q.len > 20.0).unwrap();
    d.extend(edge_rec(&other.key, 0.0, NAN, NAN, 1.0, None));
    // a light placed at run time on an unlit section before the first apply (as the editor's signals do): its
    // junctions must come out as a full build makes them (PATHVERIFY=1 checks)
    if let Some(u) = secs.iter().find(|q| q.e != two.e && q.e != other.e && q.sig[0] < 0.0 && q.sig[1] < 0.0 && q.lf >= 1.0) {
        s.signal_set(&[u.e as u32 * 2, u.e as u32 * 2 + 1], &[u.len - 2.0, u.len - 2.0], &[60.0, 0.0, 30.0, 60.0, 30.0, 30.0]);
        println!("a light placed at run time on section {}", u.e);
    }
    // and a lit junction's own lights turned off (the editor's taken-out lights): its roads now give way
    let lit_off = secs.iter().filter(|q| q.e != two.e && q.e != other.e && (q.sig[0] >= 0.0 || q.sig[1] >= 0.0)).collect::<Vec<_>>();
    for l in &lit_off {
        s.signal_off(&[l.e as u32 * 2, l.e as u32 * 2 + 1], true);
    }
    println!("the lights of {} lit sections turned off at run time", lit_off.len());
    let t = Instant::now();
    let r = s.paths_edit(&d);
    println!("1+5 lanes 3/0 and one taken out: found {:?}, {:.1} ms", r, t.elapsed().as_secs_f64() * 1e3);
    let after = sections(&s.paths_near(x, y, 300.0, 4000, ALL));
    let q = after.iter().find(|q| q.e == two.e).unwrap();
    let o = after.iter().find(|q| q.e == other.e).unwrap();
    assert_eq!((q.lf, q.lb), (3.0, 0.0), "lanes not set");
    assert_eq!((o.lf, o.lb), (0.0, 0.0), "not taken out");
    let (v1, p1) = run(&mut s, x, y, 30.0);
    println!("   after 30 s: {v1} vehicles, {p1} people");

    // 2. its middle points moved 3 m to the east
    let mids: Vec<[f32; 2]> = two.pts[1..two.pts.len() - 1].iter().map(|p| [p[0] + 3.0, p[1]]).collect();
    d.extend(edge_rec(&two.key, 0.0, NAN, NAN, 0.0, Some(&mids)));
    // 3. its first node moved 2 m north
    d.extend([1.0, two.key[0], two.key[1], two.key[0], two.key[1] + 2.0]);
    // 4. a new section from 40 m west of its middle to its middle (splits it there)
    d.extend([3.0, 1.0, 1.0, 11.0, 3.0, 0.0, 0.0, 0.0, 0.0, NAN, NAN, NAN, NAN, NAN, 0.0, 2.0, mid[0] - 40.0, mid[1], mid[0] + 0.3, mid[1]]);
    // 6. a walking spot, and a link from it to another new one
    d.extend([4.0, NAN, NAN, mid[0] - 40.0, mid[1] + 10.0, 2.0, 0.0]);
    d.extend([4.0, NAN, NAN, mid[0] - 30.0, mid[1] + 10.0, 2.0, 0.0]);
    d.extend([5.0, mid[0] - 40.0, mid[1] + 10.0, mid[0] - 30.0, mid[1] + 10.0, 0.0]);
    let t = Instant::now();
    let r = s.paths_edit(&d);
    println!("all six: found {:?}, {:.1} ms", r, t.elapsed().as_secs_f64() * 1e3);
    assert!(r.iter().all(|&v| v >= 0.0), "an edit found nothing");
    let near = s.paths_near(x, y, 300.0, 4000, ALL);
    let after = sections(&near);
    let added = after.iter().find(|q| q.e == r[4] as usize).expect("the new section is near");
    println!("   new section {}: {} points, {:.1} m", added.e, added.pts.len(), added.len);
    let (v2, p2) = run(&mut s, x, y, 30.0);
    println!("   after 30 s: {v2} vehicles, {p2} people");
    // the same edits again give the same graph (keys still found after a re-apply)
    let r2 = s.paths_edit(&d);
    assert_eq!(r, r2, "a second apply found other things");
    if let Some(l) = lit {
        // 7. a stop line moved and the section turned round
        let mut e7 = edge_rec(&l.key, 1.0, NAN, NAN, 0.0, None);
        e7[17] = 5.0;
        let mut d7 = d.clone();
        d7.extend(e7);
        let r = s.paths_edit(&d7);
        let q = sections(&s.paths_near(x, y, 300.0, 4000, ALL)).into_iter().find(|q| q.e == r[r.len() - 1] as usize);
        println!("7 a lit section {} turned round, its stop line to 5 m: signals now {:?}", l.e, q.map(|q| q.sig));
    }
    // 8. a lane's line moved 1.5 m left over its middle; 9. a turn not allowed; 10. a walking band set; 11. nobody
    // crosses it anywhere
    let g1 = geom(&s.paths_near(x, y, 300.0, 4000, ALL));
    let cur = sections(&s.paths_near(x, y, 300.0, 4000, ALL));
    let sec = cur.iter().find(|q| q.lf >= 1.0 && q.lb >= 1.0 && q.len > 40.0 && g1.walks.iter().filter(|w| w.0 == q.e).count() == 2).expect("a two-way section walked both sides");
    let p = &sec.pts;
    let (a0, b0) = (p[0], p[p.len() - 1]);
    let (dx, dy) = ((b0[0] - a0[0]) / sec.len, (b0[1] - a0[1]) / sec.len);
    let lane_at = g1.lanes.iter().find(|l| l.0 == sec.e && l.1 == 0 && l.2 == 0).unwrap().4;
    // (its lane 0 along: from its start as it is, through its middle 1.5 m further left, to its end)
    let ln_mid = [(a0[0] + b0[0]) * 0.5 - dy * 1.5 + dy * -1.6, (a0[1] + b0[1]) * 0.5 + dx * 1.5 + dx * -1.6];
    let mut d8 = d.clone();
    d8.extend([6.0, sec.key[0], sec.key[1], sec.key[2], sec.key[3], sec.key[4], sec.key[5], 0.0, 0.0, 3.0, lane_at[0], lane_at[1], ln_mid[0], ln_mid[1], b0[0], b0[1]]);
    let kt = |e: usize| cur.iter().find(|q| q.e == e).map(|q| q.key);
    let turn = g1.turns.iter().find(|t| t.0 != t.2 && kt(t.0).is_some() && kt(t.2).is_some()).expect("a turn between listed sections");
    let banned_turn = if let (Some(ka), Some(kb)) = (kt(turn.0), kt(turn.2)) {
        d8.push(7.0); d8.extend_from_slice(&ka); d8.push(turn.1 as f32); d8.extend_from_slice(&kb); d8.push(turn.3 as f32); d8.push(1.0);
        true
    } else { false };
    let mut e10 = edge_rec(&sec.key, 0.0, NAN, NAN, 0.0, None);
    let hw = g1.walks.iter().find(|w| w.0 == sec.e).unwrap().2;
    e10[19] = hw + 0.5; e10[20] = hw + 1.0; e10[23] = 7.0;
    d8.extend(e10);
    let t = Instant::now();
    let r8 = s.paths_edit(&d8);
    println!("8-11 lane line, turn, band, no crossing: found {:?}, {:.1} ms", &r8[r8.len() - 3..], t.elapsed().as_secs_f64() * 1e3);
    let t = Instant::now();
    let near8 = s.paths_near(x, y, 300.0, 4000, ALL);
    let gt = t.elapsed().as_secs_f64() * 1e3;
    let g8 = geom(&near8);
    let lane8 = g8.lanes.iter().find(|l| l.0 == sec.e && l.1 == 0 && l.2 == 0).expect("the lane");
    let walk8 = g8.walks.iter().find(|w| w.0 == sec.e && w.1 == 0).expect("the band");
    let no_cross = g8.cross.iter().filter(|c| c.1 == sec.e).all(|c| c.3 || c.0 == 1);
    println!("   lane edited {}; band {:.2}..{:.2} (set {:.2}..{:.2}) edited {}; its crossings all marked off {}; turn banned {}; paths_near {:.2} ms",
        lane8.3, walk8.2, walk8.3, hw + 0.5, hw + 1.0, walk8.4, no_cross,
        g8.turns.iter().any(|t| t.0 == turn.0 && t.1 == turn.1 && t.2 == turn.2 && t.3 == turn.3 && t.4), gt);
    assert!(lane8.3 && walk8.4 && (walk8.2 - (hw + 0.5)).abs() < 0.01 && no_cross);
    println!("   turn asked {:?}; banned now {:?}", (turn.0, turn.1, turn.2, turn.3), g8.turns.iter().filter(|t| t.4).map(|t| (t.0, t.1, t.2, t.3)).collect::<Vec<_>>());
    if banned_turn {
        assert!(g8.turns.iter().any(|t| t.0 == turn.0 && t.1 == turn.1 && t.2 == turn.2 && t.3 == turn.3 && t.4), "the turn is not marked banned");
    }
    let (v8, p8) = run(&mut s, x, y, 30.0);
    println!("   after 30 s: {v8} vehicles, {p8} people");
    // all off again: back to the city
    let t = Instant::now();
    s.paths_edit(&[]);
    let back = sections(&s.paths_near(x, y, 300.0, 4000, ALL));
    println!("all taken off: {:.1} ms, {} sections near (was {})", t.elapsed().as_secs_f64() * 1e3, back.len(), secs.len());
    assert_eq!(back.len(), secs.len());
    let (v3, p3) = run(&mut s, x, y, 30.0);
    println!("   after 30 s: {v3} vehicles, {p3} people");
    println!("ok");
}
