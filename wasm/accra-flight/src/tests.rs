use crate::fly::*;
const KT: f32 = 1.944;
fn go(f: &mut Fly, s: f32, mut each: impl FnMut(&mut Fly, f32)) { for i in 0..(s / DT) as usize { each(f, i as f32 * DT); f.step(); assert!(f.at.iter().all(|x| x.is_finite()) && f.q.0.is_finite()); } }
fn show(f: &Fly) -> String { let o = &f.o; format!("{:.0} kt, {:.0} m up, climb {:.1}, pitch {:.1}, bank {:.1}, alpha {:.1}, slip {:.1}, load {:.2}, phase {}, along {:.0} across {:.1} glide {:.1}, trim {:.2} elev {:.2} flaps {:.0}", o[0] * KT, o[3], o[1], o[5].to_degrees(), o[6].to_degrees(), o[7].to_degrees(), o[8].to_degrees(), o[9], o[30], o[34], o[33], o[35], o[19], o[17], o[14]) }

#[test]
fn stands_still() { let mut f = Fly::new(); go(&mut f, 10.0, |_, _| {}); println!("{}", show(&f)); assert!(f.v.len() < 0.6 && f.o[out::PITCH].abs() < 0.02); assert!(f.o[out::GROUND].abs() < 0.12); }

#[test]
fn leaves_the_ground_in_about_twelve_seconds() {
    let mut f = Fly::new(); let mut t = 0.0; let mut off = (0.0, 0.0); let mut steep = 0.0f32;
    go(&mut f, 40.0, |f, s| { f.c[inp::THRUST] = 1.0; t = s; if f.events & event::LIFT != 0 { off = (t, f.o[out::SPEED] * KT); f.events = 0; println!("lifts at {:.1} s, {:.0} kt, {:.0} m: {}", off.0, off.1, f.o[out::LIFTOFF], show(f)); } steep = steep.max(f.o[out::PITCH]); assert!(f.events & event::SCRAPE == 0, "scraped"); });
    println!("{}", show(&f)); assert!((10.0..13.5).contains(&off.0), "{off:?}"); assert!((280.0..450.0).contains(&f.o[out::LIFTOFF])); assert!(f.o[out::GROUND] > 120.0 && !f.wrecked); assert!(f.o[out::ACROSS].abs() < 3.0);
}
#[test]
fn let_go_it_flies_level() {
    let mut f = Fly::new(); f.aloft(0.0, 0.0, 500.0, 1.0, 110.0, 0.0, false); let mut far = 0.0f32;
    go(&mut f, 10.0, |f, _| { f.c[inp::THRUST] = 0.35; }); let z = f.at[2]; go(&mut f, 90.0, |f, s| { f.c[inp::THRUST] = if s < 30.0 { 0.35 } else if s < 60.0 { 1.0 } else { 0.2 }; far = far.max((f.at[2] - z).abs() as f32); });
    println!("off its height by {far:.1} m; {}", show(&f)); assert!(far < 12.0); assert!(f.o[out::BANK].abs() < 0.01);
}
#[test]
fn turns_and_comes_out_level() {
    for s in [-1.0f32, 1.0] { let mut f = Fly::new(); f.aloft(0.0, 0.0, 500.0, 0.0, 110.0, 0.0, false); go(&mut f, 3.0, |f, _| f.c[inp::THRUST] = 0.6); let z = f.at[2];
        let mut when = 0.0; go(&mut f, 20.0, |f, t| { f.c[inp::BANK] = s; if when == 0.0 && f.o[out::BANK] * s > 0.7 { when = t; } }); println!("bank in {when:.1} s; {} ; height {:.0}", show(&f), f.at[2] - z);
        assert!((f.o[out::BANK] * s - 0.785).abs() < 0.06 && when < 3.5 && when > 0.0); assert!(f.o[out::SLIP].abs() < 0.035); assert!((f.at[2] - z).abs() < 25.0);
        go(&mut f, 8.0, |f, _| f.c[inp::BANK] = 0.0); println!("   out: {}", show(&f)); assert!(f.o[out::BANK].abs() < 0.02); }
}
#[test]
fn climbs_and_dives_as_asked() {
    let mut f = Fly::new(); f.aloft(0.0, 0.0, 800.0, 0.0, 110.0, 0.0, false); go(&mut f, 12.0, |f, _| { f.c[inp::THRUST] = 1.0; f.c[inp::PITCH] = 1.0; }); println!("{}", show(&f)); assert!(f.o[out::PATH] > 0.22 && f.o[out::PATH] < 0.30);
    go(&mut f, 12.0, |f, _| f.c[inp::PITCH] = -1.0); println!("{}", show(&f)); assert!(f.o[out::PATH] < -0.16); go(&mut f, 12.0, |f, _| f.c[inp::PITCH] = 0.0); println!("{}", show(&f)); assert!(f.o[out::CLIMB].abs() < 1.5);
}
#[test]
fn helped_it_does_not_stall() { let mut f = Fly::new(); f.aloft(0.0, 0.0, 900.0, 0.0, 90.0, 0.0, false); let mut most = 0.0f32; go(&mut f, 60.0, |f, t| { f.c[inp::THRUST] = 0.0; f.c[inp::PITCH] = 1.0; f.c[inp::BANK] = if t > 30.0 { 1.0 } else { 0.0 }; most = most.max(f.alpha); assert!(f.o[out::STALLED] == 0.0, "{t} {}", show(f)); }); println!("most {:.1}; {}", most.to_degrees(), show(&f)); assert!(f.at[2] > 850.0); }
#[test]
fn by_hand_it_stalls_and_can_be_saved() {
    let mut f = Fly::new(); f.aloft(0.0, 0.0, 1500.0, 0.0, 85.0, 0.0, false); f.help = 0; let mut when = None;
    go(&mut f, 60.0, |f, t| { if when.is_none() { f.c[inp::THRUST] = 0.0; f.c[inp::PITCH] = 0.8; if f.o[out::STALLED] > 0.0 { when = Some((t, f.o[out::SPEED] * KT)); } } else { let to = if f.o[out::SPEED] < 80.0 { -0.14 } else { 0.03 }; f.c[inp::PITCH] = ((to - f.o[out::PITCH]) * 3.0 + f.w.1 * 3.0).clamp(-1.0, 1.0); f.c[inp::BANK] = (-f.o[out::BANK] * 2.0 - f.w.0 * 2.0).clamp(-1.0, 1.0); f.c[inp::THRUST] = 0.8; } });
    println!("stalled {when:?}; {}", show(&f)); assert!(when.is_some()); assert!(f.o[out::STALLED] == 0.0 && f.at[2] > 300.0);
}
/// what a beginner does: thrust to keep a speed, the stick let alone
fn land(f: &mut Fly, s: f32, v: f32) -> (f32, f32) { let mut touch = (0.0, 0.0); go(f, s, |f, _| { let d = f.o[out::WHEELS] >= 2.0; if d || f.o[out::GROUND] < 8.0 { f.c[inp::THRUST] = 0.0; } else { f.c[inp::THRUST] = (0.35 + (v - f.o[out::SPEED]) * 0.08).clamp(0.0, 1.0); } f.c[inp::BRAKE] = d as u32 as f32; f.c[inp::REVERSE] = d as u32 as f32; if f.events & event::TOUCH != 0 && touch.0 == 0.0 { touch = (f.o[out::SINK], f.o[out::ALONG]); println!("touch {:.2} m/s at {:.0} m, {:.0} kt: {}", touch.0, touch.1, f.o[out::SPEED] * KT, show(f)); } assert!(!f.wrecked, "{}", show(f)); }); touch }
#[test]
fn lands_from_the_slope_and_from_beside_it() {
    for (off, up, turn) in [(0.0, 0.0, 0.0), (250.0, 30.0, 0.15), (-400.0, -40.0, -0.3)] { let mut f = Fly::new(); f.aloft(off, -4000.0, (4300.0 * 0.0524 + 2.3 + up) as f64, turn, 72.0, -0.05, true); let t = land(&mut f, 95.0, 68.0); println!("{}", show(&f));
        assert!(t.0 > 0.0 && t.0 < 1.8, "{t:?}"); assert!(t.1 > 100.0 && t.1 < 1100.0); assert!(f.v.len() < 1.0, "stands"); assert!(f.o[out::ALONG] < 1900.0); assert!(f.o[out::ACROSS].abs() < 8.0); assert!(f.events & event::SCRAPE == 0); }
}
#[test]
fn lands_in_wind_and_rough_air() { for w in [-9.0f32, 9.0] { let mut f = Fly::new(); f.aloft(0.0, -4000.0, 228.0, 0.0, 74.0, -0.05, true); f.wind = crate::v3::V(w, -3.0, 0.0); f.rough = 0.6; let t = land(&mut f, 100.0, 72.0); println!("{}", show(&f)); assert!(t.0 > 0.0 && t.0 < 2.6, "{t:?}"); assert!(f.o[out::ACROSS].abs() < 20.0); } }
/// trimmed and let alone, with no help: it may wander, it does not tip over
#[test]
fn by_hand_it_is_steady() { let mut f = Fly::new(); f.aloft(0.0, 0.0, 1000.0, 0.0, 105.0, 0.0, false); go(&mut f, 20.0, |f, _| f.c[inp::THRUST] = 0.32); f.help = 0; go(&mut f, 60.0, |f, _| f.c[inp::THRUST] = 0.32); println!("{}", show(&f)); assert!(f.o[out::PITCH].abs() < 0.3 && f.o[out::BANK].abs() < 0.3 && f.o[out::STALLED] == 0.0); }
#[test]
fn flown_into_the_ground_it_is_wrecked() { let mut f = Fly::new(); f.aloft(0.0, 0.0, 300.0, 0.0, 110.0, -0.25, false); f.help = 0; go(&mut f, 25.0, |f, _| f.c[inp::PITCH] = -1.0); println!("{}", show(&f)); assert!(f.wrecked && f.v.len() < 40.0); }
#[test]
fn taxis_and_turns() { let mut f = Fly::new(); go(&mut f, 25.0, |f, _| { f.c[inp::THRUST] = if f.o[out::SPEED] < 7.0 { 0.3 } else { 0.0 }; f.c[inp::RUDDER] = 1.0; }); println!("{} heading {:.0}", show(&f), f.o[out::HEADING].to_degrees()); assert!(f.o[out::HEADING].abs() > 0.5 && f.o[out::BANK].abs() < 0.06); assert!(!f.wrecked); }
#[test]
fn nonsense_does_not_break_it() { let mut f = Fly::new(); f.aloft(0.0, 0.0, 400.0, 0.0, 100.0, 0.0, false); let mut r = 7u32; go(&mut f, 300.0, |f, t| { if (t * 120.0) as u32 % 40 == 0 { for k in 0..inp::N { r = r.wrapping_mul(1664525).wrapping_add(1013904223); f.c[k] = (r >> 16) as f32 / 32768.0 - 1.0; } r = r.wrapping_mul(1664525).wrapping_add(1013904223); f.help = r >> 27; } }); println!("{}", show(&f)); }
#[test]
fn a_step_is_cheap() { let mut f = Fly::new(); f.aloft(0.0, 0.0, 500.0, 0.0, 100.0, 0.0, false); let t = std::time::Instant::now(); for _ in 0..120_000 { f.step(); } println!("{:.2} us a step", t.elapsed().as_secs_f64() * 1e6 / 120_000.0); }

#[test]
fn stands_level() { let mut f = crate::fly::Fly::new(); f.stand(0.0, 18.6, 3.1416); let [fo, _, u] = f.q.axes(); let nose = f.at[2] as f32 + fo.2 * crate::jet::AFT - u.2 * crate::jet::UP; println!("standing: the nose's ground at {nose:.3} m, pitch {:.2} deg", fo.2.asin().to_degrees()); assert!(nose.abs() < 0.02 && fo.2.abs() < 0.002); }

/// a tug pushes it off its stand and lets it go: back in a straight line, and round when it is steered
#[test]
fn pushed_back() {
    let mut f = Fly::new(); let mut h = crate::hands::Hands::default(); f.stand(0.0, 0.0, 0.0); h.fresh(&mut f); f.push = -2.5; for _ in 0..900 { h.step(&mut f, [0.0, 0.0, 0.0, -1.0, 0.0, 0.0], true, 1.0 / 60.0); f.step(); f.step(); }
    println!("back {:.1} m, {:.2} aside, at {:.2} m/s", -f.at[1], f.at[0], f.v.1); assert!(f.at[1] < -25.0 && f.at[1] > -38.0 && f.at[0].abs() < 0.3 && (f.v.1 + 2.5).abs() < 0.3);
    for _ in 0..900 { h.step(&mut f, [0.0, 0.0, 1.0, -1.0, 0.0, 0.0], true, 1.0 / 60.0); f.step(); f.step(); } let a = f.o[out::HEADING]; println!("turned {:.0} degrees", a.to_degrees()); assert!(a.sin().abs() > 0.3 || a.cos() < 0.0);
    f.push = 0.0; for _ in 0..600 { h.step(&mut f, [0.0, 0.0, 0.0, 0.0, 1.0, 0.0], true, 1.0 / 60.0); f.step(); f.step(); } assert!(f.o[out::SPEED] < 0.1 && !f.wrecked);
}

/// a building is solid: met at a walk it stops the jet, met fast it wrecks it
#[test]
fn buildings_are_solid() {
    for (v, bad) in [(1.5f32, false), (12.0, true)] { let mut f = Fly::new(); f.stand(0.0, 0.0, 0.0); f.walls = vec![[-50.0, 60.0, 50.0, 90.0, 0.0, 15.0]]; f.push = v; for _ in 0..(120 * 50) { f.step(); } println!("nose at {:.1}, wrecked {}", f.at[1] + 18.45, f.wrecked); assert!(f.wrecked == bad && f.at[1] + 18.45 < 62.0 && f.at[1] > 20.0); }
}

/// a building that stands askew is as solid: the same run at the same wall, the whole field turned
#[test]
fn buildings_askew() {
    let way = 0.7f64; let (s, c) = way.sin_cos(); let (ox, oy) = (5300.0, -900.0);
    for (v, bad) in [(1.5f32, false), (12.0, true)] { let mut f = Fly::new(); f.stand(ox, oy, -way as f32); f.lie = [ox, oy, c, s]; f.walls = vec![[-50.0, 60.0, 50.0, 90.0, 0.0, 15.0]]; f.push = v; for _ in 0..(120 * 50) { f.step(); } let [x, y] = f.among(f.at[0], f.at[1]); println!("nose at {:.1}, {x:.1} aside, wrecked {}", y + 18.45, f.wrecked); assert!(f.wrecked == bad && y + 18.45 < 62.0 && y > 20.0 && x.abs() < 3.0); }
}

/// a roof under a wing tip: nothing above it, a wreck below it, and nothing to one that stands at its gate
#[test]
fn roofs_are_solid() {
    for (roof, bad) in [(80.0f32, false), (140.0, true)] { let mut f = Fly::new(); f.aloft(0.0, 0.0, 120.0, 0.0, 90.0, 0.0, false); f.roofs[1] = roof; for _ in 0..30 { f.step(); } assert_eq!(f.wrecked, bad, "roof at {roof}, jet at {:.0}", f.at[2]); }
    let mut f = Fly::new(); f.stand(0.0, 0.0, 0.0); f.roofs = [9.0; 7]; for _ in 0..240 { f.step(); } assert!(!f.wrecked);
}
