//! The books: what burns in each, for how long, and how its moments are laid on a sheet.
use crate::{shoot::{extent, shoot, spread, Look, Pic, Window}, sim::{Rules, Sim}};
use std::io::Write;

const COLS: usize = 8;
const FRAMES: usize = 64;
type Num<'a> = &'a (dyn Fn(&str, f32) -> f32 + Sync);
#[inline] fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

pub fn make(kind: &str, out: &str, num: Num) {
    std::fs::create_dir_all(out).unwrap();
    match kind { "ball" => ball(out, num), "puff" => puff(out, num), "flame" => flame(out, num), k => panic!("no such book: {k}") }
}
/// runs `s` to each of `times`, handing it over there
fn run(s: &mut Sim, r: &dyn Fn(f32) -> Rules, times: &[f32], dt_most: f32, mut each: impl FnMut(&Sim, usize)) {
    let begun = std::time::Instant::now(); let mut steps = 0;
    for (i, &t) in times.iter().enumerate() {
        while s.t < t - 1e-5 { let dt = (2.5 * s.h / s.quickest().max(0.5)).min(dt_most).min(t - s.t); s.step(dt, &r(s.t)); steps += 1; }
        each(s, i);
        if i % 8 == 7 { eprintln!("  {i:2}: {:.2} s, {steps} steps, quickest {:.1} m/s, {:.0} s gone", s.t, s.quickest(), begun.elapsed().as_secs_f32()); }
    }
}

fn ball(out: &str, num: Num) {
    let n = num("n", 128.0) as usize; let seed = num("seed", 7.0) as u32; let px = num("px", 192.0) as usize; let size = 12.0;
    let mut s = Sim::new([n, n, n], size, seed); let c = size * 0.5; let base = num("base", 3.6);
    // petrol thrown out of a burst tank, all of it already hot: a lumpy ball of vapour flying apart, with arms
    let lobes: Vec<[f32; 4]> = (0..18).map(|i| { let r = |k: u32| crate::sim::rnd(seed * 977 + i * 31 + k); let (a, z) = (r(1) * 6.2832, r(2) * 1.7 - 0.85); let q = (1.0f32 - (z * z).min(0.95)).sqrt(); [a.cos() * q, z, a.sin() * q, 0.25 + 0.75 * r(3)] }).collect();
    s.fill(|s, p| {
        let d = [p[0] - c, p[1] - base, p[2] - c]; let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() + 1e-4; let e = [d[0] / l, d[1] / l, d[2] / l];
        let big = s.noise(p, 1.1); let small = s.noise(p, 0.35);
        let mut arm = 0f32; for b in &lobes { arm = arm.max((e[0] * b[0] + e[1] * b[1] + e[2] * b[2]).max(0.0).powi(9) * b[3]); }
        let r0 = 0.95 + 0.45 * big[3] + 0.25 * small[3] + 0.5 * arm; let k = smooth(r0 + 0.12, r0 - 0.12, l);
        let v = (num("speed", 9.0) + 5.0 * arm + 5.0 * big[0]) * (l / r0).min(1.0) * smooth(r0 * 1.5, r0 * 0.9, l);
        ([e[0] * v + 3.0 * small[0] * k, e[1] * v + 1.0 * k + 3.0 * small[1] * k, e[2] * v + 3.0 * small[2] * k, 0.0], [(0.95 + 0.45 * small[1] + 0.25 * big[2]).clamp(0.45, 1.3) * k, 0.12 * k, k * (0.85 + 0.3 * small[2]), 0.0])
    });
    let rules = |t: f32| Rules { burn: num("burn", 3.0), light: 0.25, rich: num("rich", 0.9), heat: num("heat", 1.0), soot: num("soot", 1.9), swell: num("swell", 4.0) * (1.0 - smooth(0.5, 1.2, t)), glow: num("glow", 0.9), cool: num("cool", 0.55), lift: num("lift", 8.0), weight: 0.0, confine: num("confine", 9.0), stir: num("stir", 22.0), stir_scale: num("stirscale", 1.1), fade: num("fade", 0.93), drag: num("drag", 0.55) };
    let long = num("long", 3.4); let times: Vec<f32> = (0..FRAMES).map(|i| 0.02 + (long - 0.02) * (i as f32 / (FRAMES - 1) as f32).powf(1.55)).collect();
    let look = Look { soot: num("dense", 9.0), flame: num("dflame", 4.0), light: num("dlight", 0.3), hot: [num("hot0", 0.34), num("hot1", 1.0)] };
    let (mut pics, mut wins) = (vec![], vec![]); let mut w = 2.2f32; let mut cy = base;
    run(&mut s, &rules, &times, 1.0 / 60.0, |s, _| {
        if let Some(e) = extent(s, &look) { let half = (c - e[0]).max(e[1] - c).max((e[3] - e[2]) * 0.5) * 2.0 * 1.1; w = w.max(half); let to = (e[2] + e[3]) * 0.5; cy += (to - cy) * 0.6; w = w.max(2.0 * (e[3] - cy).max(cy - e[2]) * 1.04); }
        let win = Window { x: c, y: cy, w, h: w }; let mut p = shoot(s, win, px, px, &look, false); spread(&mut p); pics.push(p); wins.push(win);
    });
    save(out, "ball", &pics, &wins, &times, base, false);
}

fn puff(out: &str, num: Num) {
    let n = num("n", 128.0) as usize; let seed = num("seed", 5.0) as u32; let px = num("px", 128.0) as usize; let size = 8.0;
    let mut s = Sim::new([n, n, n], size, seed); let c = size * 0.5; let base = num("base", 2.3);
    // a heap of round gusts, large and small, run into each other: what it rolls into is lumpy on every side and has no arms
    let heap: Vec<[f32; 4]> = (0..26).map(|i| { let r = |k: u32| crate::sim::rnd(seed * 613 + i * 29 + k); let (a, z) = (r(1) * 6.2832, r(2) * 2.0 - 1.0); let q = (1.0 - z * z).sqrt(); let far = 0.62 * r(3).powf(0.45); let big = (0.62 - 0.45 * far) * (0.7 + 0.6 * r(4)); [a.cos() * q * far, z * far * 0.85, a.sin() * q * far, big] }).collect();
    s.fill(|s, p| {
        let d = [p[0] - c, p[1] - base, p[2] - c]; let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() + 1e-4; let (mid, small) = (s.noise(p, 0.6), s.noise(p, 0.26));
        let mut k = 0f32; for b in &heap { let e = ((d[0] - b[0]).powi(2) + (d[1] - b[1]).powi(2) + (d[2] - b[2]).powi(2)).sqrt() / (b[3] * (1.0 + 0.16 * small[3])); k = k.max(smooth(1.1, 0.8, e)); }
        let o = 1.5 * k / l.max(0.5);
        ([d[0] * o + 2.2 * mid[0] * k, d[1] * o + 1.2 * k + 2.2 * mid[1] * k, d[2] * o + 2.2 * mid[2] * k, 0.0], [0.5 * k * (0.9 + 0.35 * mid[3]), k * (0.9 + 0.3 * small[0]), 0.0, 0.0])
    });
    let rules = |_t: f32| Rules { burn: 0.0, light: 9.0, rich: 0.0, heat: 0.0, soot: 0.0, swell: 0.0, glow: 0.0, cool: num("cool", 0.7), lift: num("lift", 6.0), weight: 0.0, confine: num("confine", 7.0), stir: num("stir", 8.0), stir_scale: num("stirscale", 0.8), fade: num("fade", 0.97), drag: num("drag", 0.55) };
    let long = num("long", 3.6); let times: Vec<f32> = (0..FRAMES).map(|i| 0.16 + (long - 0.16) * (i as f32 / (FRAMES - 1) as f32).powf(1.3)).collect();
    let look = Look { soot: num("dense", 6.5), flame: 0.0, light: num("dlight", 0.5), hot: [5.0, 6.0] };
    let (mut pics, mut wins) = (vec![], vec![]); let mut w = 1.6f32; let mut cy = base;
    run(&mut s, &rules, &times, 1.0 / 50.0, |s, _| {
        if let Some(e) = extent(s, &look) { let to = (e[2] + e[3]) * 0.5; cy += (to - cy) * 0.7; w = w.max(((c - e[0]).max(e[1] - c)).max((e[3] - cy).max(cy - e[2])) * 2.0 * 1.1); }
        let win = Window { x: c, y: cy, w, h: w }; let mut p = shoot(s, win, px, px, &look, false); spread(&mut p); pics.push(p); wins.push(win);
    });
    save(out, "puff", &pics, &wins, &times, base, false);
}

/// fire standing on something: fed all the while, its end laid over its beginning so it goes round without a seam
fn flame(out: &str, num: Num) {
    let n = num("n", 128.0) as usize; let seed = num("seed", 9.0) as u32; let px = num("px", 96.0) as usize; let size = 1.6;
    let mut s = Sim::new([n, n * 2, n / 2], size, seed); let c = size * 0.5; s.edge = 0.05;
    let sd = seed;
    s.feed = Some(Box::new(move |t, p| {
        if p[1] > 0.16 { return [0.0; 4]; }
        let (x, z) = ((p[0] - c) / 0.5, (p[2] - size * 0.25) / 0.22); let r = x * x + z * z; if r > 1.0 { return [0.0; 4]; }
        // (tongues: where it is fed wanders)
        let mut k = 0.28; for i in 0..4u32 { let f = |j: u32| crate::sim::rnd(sd * 131 + i * 17 + j); let a = (t * (0.9 + 1.4 * f(1)) + 6.28 * f(2)).sin() * 0.7; let g = 0.5 + 0.5 * (t * (2.0 + 3.5 * f(3)) + 6.28 * f(4)).sin(); k += g * (-((x - a) * (x - a)) * 9.0).exp(); }
        let e = (k as f32).min(1.0) * smooth(1.0, 0.6, r); if e < 0.05 { return [0.0; 4]; }
        [1.1 * e.max(0.6), 1.2 * e, 1.6, 50.0 * e]
    }));
    let rules = |_t: f32| Rules { burn: num("burn", 2.6), light: 0.2, rich: num("rich", 0.8), heat: num("heat", 1.6), soot: num("soot", 0.35), swell: num("swell", 1.5), glow: num("glow", 2.0), cool: num("cool", 1.5), lift: num("lift", 12.0), weight: 0.0, confine: num("confine", 8.0), stir: num("stir", 9.0), stir_scale: num("stirscale", 0.5), fade: num("fade", 0.25), drag: 0.7 };
    let lap = 12usize; let step = num("step", 1.0 / 30.0); let times: Vec<f32> = (0..FRAMES + lap).map(|i| 1.6 + i as f32 * step).collect();
    let look = Look { soot: num("dense", 0.9), flame: num("dflame", 14.0), light: 0.5, hot: [num("hot0", 0.4), num("hot1", 1.0)] };
    let win = Window { x: c, y: size * 0.75, w: size, h: size * 1.5 }; let mut all: Vec<Pic> = vec![];
    run(&mut s, &rules, &times, 1.0 / 90.0, |s, _| { all.push(shoot(s, win, px, px * 3 / 2, &look, true)); });
    for i in 0..lap { let k = (i as f32 + 0.5) / lap as f32; let (head, tail) = all.split_at_mut(FRAMES); let (p, q) = (&mut head[i], &tail[i]);
        for j in 0..p.a.len() { let (ka, kb) = (p.a[j][3] * k, q.a[j][3] * (1.0 - k)); let o = (ka + kb).max(1e-5); for e in 0..3 { p.a[j][e] = (p.a[j][e] * ka + q.a[j][e] * kb) / o; p.b[j][e] = (p.b[j][e] * ka + q.b[j][e] * kb) / o; } p.a[j][3] = ka + kb; p.b[j][3] = p.b[j][3] * k + q.b[j][3] * (1.0 - k); for e in 0..2 { p.v[j][e] = (p.v[j][e] * ka + q.v[j][e] * kb) / o; } } }
    all.truncate(FRAMES); for p in &mut all { spread(p); }
    save(out, "flame", &all, &vec![win; FRAMES], &times[..FRAMES], 0.0, true);
}

fn png(path: &str, w: usize, h: usize, d: &[u8], kind: png::ColorType) {
    let mut e = png::Encoder::new(std::io::BufWriter::new(std::fs::File::create(path).unwrap()), w as u32, h as u32); e.set_color(kind); e.set_depth(png::BitDepth::Eight); e.set_compression(png::Compression::Fast); e.write_header().unwrap().write_image_data(d).unwrap();
}
/// how far a frame's width a picture can move between two frames, kept in a byte
const REACH: f32 = 0.2;
fn save(out: &str, name: &str, p: &[Pic], win: &[Window], times: &[f32], base: f32, round: bool) {
    let (w, h) = (p[0].w, p[0].h); let rows = FRAMES / COLS; let (aw, ah) = (w * COLS, h * rows);
    let (mut a, mut b, mut look) = (vec![0u8; aw * ah * 4], vec![0u8; aw * ah * 4], vec![0u8; aw * ah * 3]);
    let q = 4usize; let (mw, mh) = (w / q, h / q); let mut m = vec![128u8; mw * COLS * mh * rows * 3]; let mut most = 0f32;
    let dark = if name == "puff" { 0.22 } else { 0.07 }; let by = |v: f32| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
    for (i, f) in p.iter().enumerate() {
        let (ox, oy) = (i % COLS * w, i / COLS * h);
        for y in 0..h { for x in 0..w { let j = y * w + x; let k = (oy + y) * aw + ox + x; let (pa, pb) = (f.a[j], f.b[j]); let heat = (pb[3] / 1.25).max(0.0).sqrt();
            for e in 0..4 { a[k * 4 + e] = by(pa[e]); } for e in 0..3 { b[k * 4 + e] = by(pb[e]); } b[k * 4 + 3] = by(heat);
            // to look at: the sun up and to the right in front, a little sky, over grey-blue
            let l = dark * (1.5 * (pa[0] + 1.3 * pa[1] + 0.7 * pb[2]) / 3.0 + 0.35 * (pa[1] + pb[2] + pb[0])); let fire = pb[3];
            let bg = if round { [0.02f32, 0.022, 0.026] } else { [0.52, 0.58, 0.66] }; let hot = [fire * 3.2, fire * fire * 1.9, fire * fire * fire * 0.75];
            for e in 0..3 { let v = bg[e] * (1.0 - pa[3]) + pa[3] * l + hot[e]; let v = v * 1.15; look[k * 3 + e] = by((v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)).powf(1.0 / 2.2)); }
        } }
        let n = if i + 1 < FRAMES { i + 1 } else if round { 0 } else { i }; let dt = if i + 1 < FRAMES { times[i + 1] - times[i] } else if round { times[1] - times[0] } else { 0.0 };
        for y in 0..mh { for x in 0..mw {
            let (mut v, mut o) = ([0f32; 2], 0f32); for t in 0..q * q { let j = (y * q + t / q) * w + x * q + t % q; let k = f.a[j][3] + 0.01; v[0] += f.v[j][0] * k; v[1] += f.v[j][1] * k; o += k; }
            let pos = [win[i].x + ((x as f32 + 0.5) / mw as f32 - 0.5) * win[i].w, win[i].y + (0.5 - (y as f32 + 0.5) / mh as f32) * win[i].h];
            let d = [((pos[0] + v[0] / o * dt - win[n].x) / win[n].w - (pos[0] - win[i].x) / win[i].w), -((pos[1] + v[1] / o * dt - win[n].y) / win[n].h - (pos[1] - win[i].y) / win[i].h)];
            most = most.max(d[0].abs()).max(d[1].abs()); let k = ((i / COLS * mh + y) * mw * COLS + i % COLS * mw + x) * 3; for e in 0..2 { m[k + e] = (d[e] / REACH * 127.0 + 128.0).clamp(0.0, 255.0) as u8; }
        } }
    }
    png(&format!("{out}/{name}_a.png"), aw, ah, &a, png::ColorType::Rgba); png(&format!("{out}/{name}_b.png"), aw, ah, &b, png::ColorType::Rgba);
    png(&format!("{out}/{name}_v.png"), mw * COLS, mh * rows, &m, png::ColorType::Rgb); png(&format!("{out}/{name}_look.png"), aw, ah, &look, png::ColorType::Rgb);
    let mut j = std::fs::File::create(format!("{out}/{name}.json")).unwrap(); let list = |f: &dyn Fn(usize) -> f32| (0..FRAMES).map(|i| format!("{:.3}", f(i))).collect::<Vec<_>>().join(",");
    writeln!(j, "{{\"reach\":{REACH},\"time\":[{}],\"wide\":[{}],\"up\":[{}]}}", list(&|i| times[i] - times[0]), list(&|i| win[i].w), list(&|i| win[i].y - base)).unwrap();
    eprintln!("{name}: {aw} x {ah}, moves {most:.3} of a frame at most");
}
