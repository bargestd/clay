//! A pair of seats, as the maker's 90 have them: the cushions sewn in panels, a cloth over the head, hard shell behind with its tray and pocket, three arms, belts, legs on
//! their tracks. Its middle on the floor, its backs' foot at y 0, looking forward (-y).
use super::surf::*;
use accra_rooms::{finish as F, Mesh, P};

pub const LEATHER: Paint = ([58, 66, 84], F::LEATHER);
const PANEL: Paint = ([68, 77, 97], F::LEATHER);
/// (the cloth over the head takes the airline's colour: marked by its own finish)
pub const CLOTH: Paint = ([220, 216, 206], super::cabin::OURS);
const SHELL: Paint = ([150, 152, 154], F::SATIN);
const DARK: Paint = ([66, 69, 74], F::SATIN);
const ALLOY: Paint = ([176, 178, 180], F::ANODISED);

pub fn pair(level: u8) -> Mesh {
    let mut m = Mesh::default();
    let (big, mid) = match level { 0 => ((20, 10), (12, 6)), 1 => ((10, 6), (6, 4)), _ => ((6, 4), (4, 2)) };
    let lean = 13f32.to_radians();
    // (a place on the back: up it, and out behind it)
    let on = |x: f32, u: f32, out: f32| -> P { [x, 0.02 + u * lean.sin() + out * lean.cos(), 0.42 + u * lean.cos() - out * lean.sin()] };
    let mut put = |c: P, h: P, e: [f32; 2], tilt: f32, (n, k): (usize, usize), p: Paint| soft(&mut m, Soft { c, h, e, tilt, n, k }, p);
    for x in [-0.236f32, 0.236] {
        put([x, -0.225, 0.400], [0.212, 0.245, 0.070], [0.42, 0.28], -0.06, big, LEATHER);
        if level < 2 { put([x, -0.452, 0.392], [0.205, 0.050, 0.066], [0.6, 0.35], 0.0, mid, PANEL); put([x, -0.20, 0.412], [0.135, 0.20, 0.070], [0.42, 0.28], -0.06, mid, PANEL); }
        if level < 2 {
            put(on(x, 0.150, 0.0), [0.140, 0.052, 0.135], [0.4, 0.42], lean, big, PANEL);
            put(on(x, 0.400, 0.004), [0.140, 0.050, 0.130], [0.4, 0.42], lean, big, PANEL);
            for s in [-1.0f32, 1.0] { put(on(x + s * 0.163, 0.285, 0.0), [0.049, 0.066, 0.275], [0.32, 0.55], lean, mid, LEATHER); }
            put(on(x, 0.625, 0.006), [0.182, 0.062, 0.125], [0.42, 0.45], lean, big, LEATHER);
            put(on(x, 0.640, 0.004), [0.150, 0.0715, 0.121], [0.42, 0.13], lean, if level == 0 { (28, 10) } else { big }, CLOTH);
        } else { put(on(x, 0.36, 0.01), [0.205, 0.062, 0.385], [0.3, 0.35], lean, big, LEATHER); put(on(x, 0.640, 0.004), [0.140, 0.0705, 0.116], [0.3, 0.3], lean, mid, CLOTH); }
        put(on(x, 0.345, 0.066), [0.204, 0.020, 0.360], [0.18, 0.22], lean, if level == 0 { (16, 8) } else { mid }, SHELL);
        if level < 2 {
            put(on(x, 0.400, 0.090), [0.186, 0.009, 0.125], [0.12, 0.14], lean, mid, ([172, 174, 175], F::SATIN));
            put(on(x, 0.120, 0.094), [0.172, 0.014, 0.115], [0.2, 0.2], lean, mid, DARK);
        }
        if level == 0 {
            put(on(x, 0.537, 0.092), [0.022, 0.008, 0.011], [0.5, 0.5], lean, (8, 4), DARK);
            // (the belt, across the seat to its buckle)
            for s in [-1.0f32, 1.0] { put([x + s * 0.105, -0.115, 0.476], [0.098, 0.024, 0.0035], [0.3, 0.3], -0.04, (8, 4), ([22, 24, 30], F::CLOTH)); }
            put([x + 0.01, -0.118, 0.483], [0.030, 0.026, 0.008], [0.3, 0.3], -0.04, (10, 4), ([190, 190, 190], F::ANODISED));
        }
    }
    for x in [-0.470f32, 0.0, 0.470] {
        let w = if x == 0.0 { 0.024 } else { 0.021 };
        put([x, -0.215, 0.640], [w, 0.200, 0.017], [0.5, 0.3], 0.0, mid, DARK);
        if level < 2 { put([x, -0.200, 0.606], [w * 0.8, 0.180, 0.030], [0.25, 0.25], 0.0, mid, SHELL); }
        put([x, -0.020, 0.530], [w * 0.8, 0.034, 0.115], [0.3, 0.3], 0.12, mid, SHELL);
        if level < 2 && x != 0.0 { put([x, -0.210, 0.400], [0.012, 0.230, 0.052], [0.3, 0.2], 0.0, mid, SHELL); }
    }
    let n = if level == 0 { 10 } else { 5 };
    if level < 2 { for y in [-0.36f32, -0.06] { bar(&mut m, &[[-0.455, y, 0.318], [0.455, y, 0.318]], 0.019, n, ALLOY); } }
    for x in [-0.215f32, 0.215] {
        bar(&mut m, &[[x, -0.44, 0.012], [x, -0.36, 0.318]], 0.014, n, ALLOY);
        bar(&mut m, &[[x, 0.055, 0.012], [x, -0.06, 0.318]], 0.014, n, ALLOY);
        if level == 0 { bar(&mut m, &[[x, 0.055, 0.03], [x, -0.36, 0.30]], 0.010, 8, ALLOY); }
        if level < 2 { boxed(&mut m, [x - 0.018, -0.47, 0.0], [x + 0.018, 0.09, 0.014], 1.0, 16, ALLOY); boxed(&mut m, [x - 0.10, -0.30, 0.235], [x + 0.10, -0.12, 0.300], 1.0, 0, ([200, 90, 24], F::CLOTH)); }
    }
    m
}
