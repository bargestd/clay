//! A runway's lamps (docs/research/flying/reports/flying.md, "The runway"): edges, thresholds, ends, middle, the lights before it and the four of the glide path at each end. Each is a place
//! and what it shows from either way along the runway; the page draws them as points.
/// floats a lamp: east, north, up; the way its light goes (rad, clockwise from north; its back shows the second colour); front and back colour (0 none, 1 white, 2 amber, 3 green, 4 red, 5 white over red at an angle); size; that angle (rad)
pub const REC: usize = 8;
pub fn runway(at: [f64; 2], way: f32, long: f32, wide: f32, level: f32) -> Vec<f32> {
    let mut o = Vec::new(); let (s, c) = way.sin_cos(); let pi = std::f32::consts::PI;
    let mut put = |along: f32, right: f32, up: f32, to: f32, a: f32, b: f32, size: f32, t: f32| o.extend([(at[0] + (along * s + right * c) as f64) as f32, (at[1] + (along * c - right * s) as f64) as f32, level + up, to, a, b, size, t]);
    let e = wide * 0.5 + 1.5; let n = (long / 60.0) as i32;
    // the edges each 60 m: amber over the last 600 m of whoever comes along
    for i in 0..=n { let x = long * i as f32 / n as f32; for q in [-e, e] { put(x, q, 0.35, way + pi, if long - x < 600.0 { 2.0 } else { 1.0 }, if x < 600.0 { 2.0 } else { 1.0 }, 1.0, 0.0); } }
    // the middle each 15 m: white, red and white over the last 900, red over the last 300
    let m = (long / 15.0) as i32; let col = |left: f32, i: i32| if left < 300.0 { 4.0 } else if left < 900.0 && i % 2 == 0 { 4.0 } else { 1.0 };
    for i in 1..m { let x = long * i as f32 / m as f32; put(x, 0.0, 0.02, way + pi, col(long - x, i), col(x, i), 0.45, 0.0); }
    // its two ends: green to who lands over them, red to who rolls up to them
    for k in 0..=20 { let q = -wide * 0.5 + wide * k as f32 / 20.0; put(-1.5, q, 0.2, way + pi, 3.0, 4.0, 0.9, 0.0); put(long + 1.5, q, 0.2, way, 3.0, 4.0, 0.9, 0.0); }
    for (x0, d, to) in [(0.0, 1.0, way + pi), (long, -1.0, way)] {
        // before each: a line of bars each 30 m, a wide one at 300 m
        for i in 1..=24 { let x = x0 - d * 30.0 * i as f32; for q in -2..=2 { put(x, q as f32 * 1.1, 0.5, to, 1.0, 0.0, 1.1, 0.0); } if i == 10 { for q in 3..=13 { for r in [-1.0, 1.0] { put(x, r * q as f32 * 1.3, 0.5, to, 1.0, 0.0, 1.1, 0.0); } } } }
        // the glide path's four, to the left of who lands, 300 m in: the one nearest the runway turns white last
        for k in 0..4 { let t = [3.5f32, 3.167, 2.833, 2.5][k]; put(x0 + d * 300.0, -d * (wide * 0.5 + 15.0 + 9.0 * k as f32), 0.7, to, 5.0, 0.0, 2.6, t.to_radians()); }
    }
    o
}
