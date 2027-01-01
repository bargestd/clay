//! What stands under and about the shell: the legs and their wheels down to the ground (the model from outside had its nose wheel a hand's breadth in the air), the fans, the
//! lamps, the stairs that are the front door let down.
use super::{cabin::*, hull, surf::*, DOOR, FLOOR};
use accra_rooms::{finish as F, Mesh, P};

const TYRE: Paint = ([28, 28, 29], RUBBER);
const LEG: Paint = ([196, 198, 200], F::SATIN);
const CHROME: Paint = ([205, 207, 210], F::CHROME);
const HUB: Paint = ([170, 172, 174], F::ANODISED);
/// a wheel on its axle at `c`, looking out along x by `s`
fn wheel(m: &mut Mesh, c: P, r: f32, w: f32, s: f32, n: usize, fine: bool) {
    let h = w * 0.5; let a = [c[0] - s * h, c[1], c[2]];
    let mut p = vec![(0.10 * w, 0.50 * r), (0.02 * w, 0.62 * r), (0.0, 0.74 * r), (0.06 * w, 0.88 * r), (0.20 * w, 0.97 * r)];
    // (the tread's four grooves)
    if fine { for g in [0.32f32, 0.44, 0.56, 0.68] { p.extend([((g - 0.018) * w, r), ((g - 0.012) * w, r - 0.008), ((g + 0.012) * w, r - 0.008), ((g + 0.018) * w, r)]); } } else { p.push((0.5 * w, r)); }
    p.extend([(0.80 * w, 0.97 * r), (0.94 * w, 0.88 * r), (w, 0.74 * r), (0.98 * w, 0.62 * r), (0.90 * w, 0.50 * r)]);
    turned(m, a, [s, 0.0, 0.0], &p, n, TYRE);
    turned(m, a, [s, 0.0, 0.0], &[(0.90 * w, 0.505 * r), (0.93 * w, 0.49 * r), (0.80 * w, 0.44 * r), (0.62 * w, 0.36 * r), (0.66 * w, 0.20 * r), (0.92 * w, 0.17 * r), (0.96 * w, 0.12 * r), (0.97 * w, 0.0)], n, HUB);
    turned(m, a, [-s, 0.0, 0.0], &[(-0.10 * w, 0.505 * r), (-0.20 * w, 0.40 * r), (-0.20 * w, 0.0)], n, ([90, 92, 94], F::ANODISED));
    if fine { for k in 0..9 { let t = std::f32::consts::TAU * k as f32 / 9.0; let q = [a[0] + s * 0.63 * w, a[1] + t.cos() * 0.29 * r, a[2] + t.sin() * 0.29 * r]; turned(m, q, [s, 0.0, 0.0], &[(0.0, 0.016), (0.016, 0.014), (0.017, 0.0)], 6, STEEL); } }
}
/// one wheel by itself, 1 m across its radius, looking out along x: the four-engined jet's eighteen (src/airport/jumbo.ts)
pub fn lone(level: u8) -> Mesh { let mut m = Mesh::default(); wheel(&mut m, [0.0; 3], 1.0, 1.05, 1.0, [20, 12, 8][level as usize], false); m }
const STEEL: Paint = ([150, 152, 155], F::ANODISED);
/// level 0 near, 1 middle, 2 far
pub fn gear(level: u8) -> Mesh {
    let mut m = Mesh::default(); let m = &mut m; let fine = level == 0; let n = [28, 16, 8][level as usize]; let b = [12, 8, 5][level as usize];
    for s in [-1.0f32, 1.0] {
        // the main legs, under the wing's root: the tube, its bright piston, the links behind, the brace up to the body, the door on its outside
        let (x, y) = (s * 2.115, 19.72); let r = 0.485;
        for k in [-1.0f32, 1.0] { wheel(m, [x + k * 0.335, y, r], r, 0.37, if k == s { s } else { -s }, n, fine); }
        turned(m, [x - 0.44, y, r], [1.0, 0.0, 0.0], &[(0.0, 0.0), (0.0, 0.055), (0.88, 0.055), (0.88, 0.0)], b, LEG);
        turned(m, [x, y, r - 0.06], [0.0, 0.0, 1.0], &[(0.0, 0.0), (0.0, 0.085), (0.16, 0.085), (0.19, 0.07)], b, LEG);
        turned(m, [x, y, r + 0.12], [0.0, 0.0, 1.0], &[(0.0, 0.058), (0.30, 0.058)], b, CHROME);
        turned(m, [x, y, r + 0.40], [0.0, 0.0, 1.0], &[(-0.02, 0.06), (-0.02, 0.10), (0.06, 0.10), (0.07, 0.088), (0.90, 0.088)], b, LEG);
        if level < 2 {
            bar(m, &[[x, y + 0.09, r + 0.05], [x, y + 0.31, r + 0.27], [x, y + 0.10, r + 0.50]], 0.026, 8, LEG);
            bar(m, &[[x, y, r + 0.55], [s * 1.08, y - 0.04, 1.52]], 0.045, b, LEG); bar(m, &[[x, y - 0.03, r + 0.62], [s * 1.95, y - 0.85, 1.66]], 0.032, b, LEG);
            boxed(m, [(x + s * 0.13).min(x + s * 0.155), y - 0.32, 0.98], [(x + s * 0.13).max(x + s * 0.155), y + 0.30, 1.78], 0.4, 0, ([236, 237, 238], F::GLOSS));
        }
        if fine { bar(m, &[[x + 0.05, y - 0.10, r + 0.95], [x + 0.06, y - 0.11, r + 0.42], [x + 0.10, y - 0.07, r + 0.10], [x + 0.20, y - 0.02, r]], 0.009, 6, TYRE); bar(m, &[[x - 0.05, y - 0.10, r + 0.95], [x - 0.06, y - 0.11, r + 0.42], [x - 0.10, y - 0.07, r + 0.10], [x - 0.20, y - 0.02, r]], 0.009, 6, TYRE); }
    }
    // the nose leg, raked forward a little, two small wheels, its two lamps
    let (y, r) = (2.50, 0.235); let top: P = [0.0, 2.72, 1.50];
    for s in [-1.0f32, 1.0] { wheel(m, [s * 0.165, y, r], r, 0.16, s, n, fine); }
    turned(m, [-0.22, y, r], [1.0, 0.0, 0.0], &[(0.0, 0.0), (0.0, 0.034), (0.44, 0.034), (0.44, 0.0)], b, LEG);
    let at = |t: f32| -> P { [0.0, y + (top[1] - y) * t, r + (top[2] - r) * t] };
    let way = [0.0, top[1] - y, top[2] - r];
    turned(m, at(-0.04), way, &[(0.0, 0.0), (0.0, 0.058), (0.11, 0.058), (0.13, 0.044)], b, LEG); turned(m, at(0.05), way, &[(0.0, 0.038), (0.36, 0.038)], b, CHROME); turned(m, at(0.30), way, &[(-0.02, 0.04), (-0.02, 0.072), (0.05, 0.072), (0.06, 0.060), (0.92, 0.060)], b, LEG);
    if level < 2 {
        bar(m, &[[0.0, y - 0.05, r + 0.04], [0.0, y - 0.22, r + 0.20], [0.0, y + 0.02, r + 0.42]], 0.018, 8, LEG); bar(m, &[at(0.62), [0.0, 3.42, 1.44]], 0.034, b, LEG);
        for s in [-1.0f32, 1.0] { boxed(m, [(s * 0.23).min(s * 0.245), 1.95, 1.10], [(s * 0.23).max(s * 0.245), 3.05, 1.50], 0.4, 0, ([236, 237, 238], F::GLOSS)); let q = [s * 0.075, 2.555, 1.06]; turned(m, q, [0.0, -1.0, -0.08], &[(-0.05, 0.02), (0.0, 0.052), (0.02, 0.055), (0.022, 0.049)], 14, ([60, 62, 64], F::SATIN)); turned(m, [q[0], q[1] - 0.018, q[2]], [0.0, -1.0, -0.08], &[(0.0, 0.049), (0.004, 0.0)], 14, ([214, 220, 224], F::CHROME)); }
        // the wells' floors, dark, where the legs go up
        flat(m, [[-0.23, 1.95, 1.462], [0.23, 1.95, 1.462], [0.23, 3.05, 1.395], [-0.23, 3.05, 1.395]], 0.6, Look::Way([0.0, 0.0, -1.0]), ([24, 24, 26], F::PAINT));
    }
    // beacons on its back and under it, its tail lamp
    for (c, col) in [([0.0f32, 13.2, 4.385], [190u8, 24, 18]), ([0.0, 15.6, 1.18], [190, 24, 18])] { soft(m, Soft { c, h: [0.055, 0.085, 0.05], e: [0.8, 0.8], tilt: 0.0, n: 12, k: 6 }, (col, F::GLOSS)); }
    std::mem::take(m)
}
/// a fan and its spinner about the line it turns on, blowing aft from y 0
pub fn fan(level: u8) -> Mesh {
    let mut m = Mesh::default(); let m = &mut m; let (n, k, r0, r1) = ([28, 28, 14][level as usize], [7, 4, 2][level as usize], 0.165f32, 0.572f32);
    let tau = std::f32::consts::TAU;
    for b in 0..n {
        let a0 = tau * b as f32 / n as f32;
        let row = |t: f32| -> [P; 3] { let r = r0 + (r1 - r0) * t; let twist = 0.55 + 0.62 * t; let c = (0.105 + 0.075 * t) * if n < 20 { 1.6 } else { 1.0 }; let sweep = 0.05 * t * t;
            [-0.5f32, 0.0, 0.5].map(|u| { let (across, along) = (u * c * twist.sin(), u * c * twist.cos() + sweep + 0.016 * (1.0 - 4.0 * u * u)); let a = a0 + across / r; [a.cos() * r, along, a.sin() * r] }) };
        let rows: Vec<Vec<P>> = (0..=k).map(|i| row(i as f32 / k as f32).to_vec()).collect();
        for d in [-1.0f32, 1.0] { sheet(m, &rows, Look::Way([0.0, d, 0.0]), ([88, 90, 95], F::ANODISED)); }
    }
    turned(m, [0.0, 0.10, 0.0], [0.0, -1.0, 0.0], &[(0.0, 0.17), (0.09, 0.168), (0.16, 0.140), (0.24, 0.090), (0.30, 0.036), (0.312, 0.0)], if level == 0 { 28 } else { 12 }, ([168, 170, 172], F::ANODISED));
    // (the white curl painted on it, that shows it turns)
    if level == 0 { let rows: Vec<Vec<P>> = (0..=14).map(|i| { let t = i as f32 / 14.0; let a = t * 4.4; let r = 0.150 - 0.115 * t; let y = 0.10 - (0.135 + 0.150 * t); [-0.012f32, 0.012].iter().map(|w| { let r = r + w * 0.8; [a.cos() * r, y - 0.004 + w * -0.9 * -1.0, a.sin() * r] }).collect() }).collect(); sheet(m, &rows, Look::Way([0.0, -1.0, 0.0]), ([240, 240, 238], F::GLOSS)); }
    // what is behind the blades
    turned(m, [0.0, 0.16, 0.0], [0.0, -1.0, 0.0], &[(0.0, 0.60), (0.001, 0.0)], if level == 0 { 32 } else { 12 }, ([12, 12, 13], F::PAINT));
    std::mem::take(m)
}
/// the front door let down: its steps from the sill to the ground, rails both sides
pub fn stairs() -> Mesh {
    let mut m = Mesh::default(); let m = &mut m; let mid = 0.5 * (DOOR[0] + DOOR[1]); let half = 0.40; const N: usize = 9;
    let (a, b) = ([hull(FLOOR) - 0.01, FLOOR - 0.03], [2.93f32, 0.10f32]); let at = |t: f32, up: f32| -> [f32; 2] { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up] };
    let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt(); let nrm = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    // the leaf itself, its outside underneath
    for (o, d, p) in [(-0.10f32, -1.0f32, ([238, 239, 240], F::GLOSS)), (-0.055, 1.0, ([120, 122, 124], F::SATIN))] {
        let rows: Vec<Vec<P>> = steps(0.0, 1.0, 0.12).iter().map(|&t| steps(-half - 0.06, half + 0.06, 0.3).iter().map(|&y| { let q = at(t, 0.0); [q[0] + nrm[0] * o, mid + y, q[1] + nrm[1] * o] }).collect()).collect();
        sheet(m, &rows, Look::Way([nrm[0] * d, 0.0, nrm[1] * d]), p); }
    for s in [-1.0f32, 1.0] {
        let y0 = mid + s * (half + 0.03); let y1 = mid + s * (half + 0.06);
        let rows: Vec<Vec<P>> = steps(0.0, 1.0, 0.12).iter().map(|&t| { let q = at(t, 0.0); [(-0.10f32, y1), (0.10, y1), (0.10, y0), (-0.06, y0)].iter().map(|&(o, y)| [q[0] + nrm[0] * o, y, q[1] + nrm[1] * o]).collect() }).collect();
        let c = at(0.5, 0.0); sheet(m, &rows, Look::From([c[0], mid + s * (half + 0.045), c[1]]), ([206, 208, 208], F::SATIN));
        // the rail: up from the leaf, along, down
        let post = |t: f32| -> P { let q = at(t, 0.0); [q[0], y0 + s * 0.015, q[1] + 0.06] }; let hand = |t: f32| -> P { let q = at(t, 0.0); [q[0] + 0.02, y0 + s * 0.05, q[1] + 0.92] };
        bar(m, &[post(0.04), hand(0.0), hand(0.35), hand(0.7), hand(0.97), post(0.99)], 0.017, 8, CHROME); bar(m, &[post(0.5), hand(0.5)], 0.012, 6, CHROME);
        bar(m, &[[at(0.02, 0.0)[0], y0 + s * 0.03, at(0.02, 0.0)[1] + 0.50], [at(0.98, 0.0)[0], y0 + s * 0.03, at(0.98, 0.0)[1] + 0.50]], 0.009, 6, CHROME);
    }
    for i in 0..N {
        let q = at((i as f32 + 0.72) / N as f32, 0.055); let (x0, x1) = (q[0] - 0.13, q[0] + 0.10);
        boxed(m, [x0, mid - half, q[1] - 0.028], [x1, mid + half, q[1]], 0.3, 0, ([92, 94, 96], F::SATIN));
        flat(m, [[x1 - 0.035, mid - half, q[1] + 0.002], [x1 + 0.001, mid - half, q[1] + 0.002], [x1 + 0.001, mid + half, q[1] + 0.002], [x1 - 0.035, mid + half, q[1] + 0.002]], 0.5, Look::Way([0.0, 0.0, 1.0]), ([226, 178, 30], F::SATIN));
    }
    for y in [mid - 0.30, mid + 0.30] { turned(m, [b[0] - 0.03, y - 0.03, 0.055], [0.0, 1.0, 0.0], &[(0.0, 0.0), (0.0, 0.055), (0.06, 0.055), (0.06, 0.0)], 14, TYRE); }
    std::mem::take(m)
}
