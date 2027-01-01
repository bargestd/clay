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
/// the lamps an aircraft carries, as points for the page (src/airport/jetLamps.ts), twelve numbers each: its place in the model's own axes (x to its left, up, z to its front), what it does (0 always
/// lit, 1 the red beacons, 2 the white strobes, 3 the landing lights), its colour and how strong it is, and the way it shows with the cosine of how far round. (The rules of the air: red on the left and
/// green on the right from ahead to 110 degrees, white 70 degrees either side of behind. The places are the two shells' own, found by cutting them)
pub const LAMP: usize = 12;
pub fn craft(jumbo: bool) -> Vec<f32> {
    const RED: [f32; 3] = [1.0, 0.04, 0.02]; const GREEN: [f32; 3] = [0.03, 1.0, 0.35]; const WHITE: [f32; 3] = [1.0, 0.96, 0.9]; const ROUND: [f32; 4] = [0.0, 0.0, 1.0, -1.1];
    let (tip, back, belly, tail, root, most) = if jumbo { ([29.6f32, 6.86, -43.1], [0.0f32, 10.68, -24.5], [0.0f32, 2.8, -37.5], [0.0f32, 8.9, -66.3], [5.0f32, 4.25, -20.3], 1.5) } else { ([11.0, 1.95, -20.75], [0.0, 4.46, -13.2], [0.0, 1.12, -15.6], [0.0, 4.66, -33.6], [2.2, 1.74, -15.45], 1.0) };
    let mut o = Vec::with_capacity(LAMP * 9); let mut put = |p: [f32; 3], kind: f32, c: [f32; 3], strong: f32, way: [f32; 4]| { o.extend(p); o.push(kind); o.extend(c); o.push(strong * most); o.extend(way); };
    let (s, c) = 55f32.to_radians().sin_cos();
    for (r, hue) in [(1.0f32, RED), (-1.0, GREEN)] { let at = [tip[0] * r, tip[1], tip[2]]; put(at, 0.0, hue, 1.0, [s * r, 0.0, c, c]); put([at[0], at[1] + 0.03, at[2] - 0.25], 2.0, WHITE, 4.0, ROUND); put([root[0] * r, root[1], root[2] + 0.05], 3.0, WHITE, 6.0, [0.0, 0.0, 1.0, 0.8]); }
    put(tail, 0.0, WHITE, 0.8, [0.0, 0.0, -1.0, 0.342]); put(back, 1.0, RED, 2.2, ROUND); put(belly, 1.0, RED, 2.2, ROUND); o
}
/// the landing lights' beam on the ground before it, as one of the game's moving lights (wasm/accra-lights `REC`; both wings' as one, for the two lie over each other from 20 m on). `m`: where it is, as three has it
pub fn beam(m: &[f32]) -> [f32; 20] {
    let p = |x: [f32; 3]| [0, 1, 2].map(|k| m[k] * x[0] + m[4 + k] * x[1] + m[8 + k] * x[2] + m[12 + k]); let (at, d) = (p([0.0, 1.5, 0.3]), [m[8], m[9], m[10]]);
    const CD: f32 = 260_000.0;
    // (no glow of its own: its lamps are `craft`'s.) (A real one is 600,000 cd and up; the game's night does not open its eye to the dark: by eye, as the train's are)
    [at[0], at[1], at[2], 260.0, d[0], d[1], d[2], 0.045, CD, CD * 0.95, CD * 0.86, 1.0 / 0.34, 0.12, 1.0 / 0.16, 2.0 + 16.0, 0.0, 0.0, 0.0, 0.0, 0.0]
}
#[cfg(test)]
mod tests {
    #[test]
    fn an_aircraft_s_lamps() {
        for j in [false, true] { let o = super::craft(j); assert!(o.len() == 9 * super::LAMP && o.iter().all(|v| v.is_finite()));
            // red on its left (x), green on its right, each seen from ahead and from its own side, neither from behind
            for (k, left) in [(0usize, true), (3, false)] { let q = &o[k * super::LAMP..]; assert!((q[0] > 0.0) == left && (q[4] > q[5]) == left); let sees = |x: f32, z: f32| x * q[8] + z * q[10] >= q[11] - 1e-3; assert!(sees(0.0, 1.0) && sees(if left { 1.0 } else { -1.0 }, 0.0) && !sees(0.0, -1.0)); } }
        let mut m = [0.0f32; 16]; m[0] = 1.0; m[5] = 1.0; m[10] = 1.0; m[15] = 1.0; let b = super::beam(&m); assert!(b[6] == 1.0 && b[3] > 100.0 && b[14] == 18.0);
    }
}
