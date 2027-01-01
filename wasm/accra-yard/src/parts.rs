//! What stands in a workshop: tyres, a compressor, drums, a bench, panels for the sprayer, a washer, an engine on its stand, the
//! charger at a pump island. Sizes are real ones. Small things near only; the far model (yard.rs) has its own plain boxes.
use crate::mesh::{layer::*, *};
use std::f32::consts::{PI, TAU};

pub const STEEL_DARK: S = S { layer: STEEL, paint: 0.0, tint: 0x5a5e62, metal: 0.7, glow: 0.0 };
pub const BARE: S = S { layer: STEEL, paint: 0.0, tint: 0xd6d8da, metal: 0.8, glow: 0.0 };
pub const BLACK: S = painted(PLASTIC, 0x1b1c1e);
pub const WOOD: S = raw(TIMBER, 0xffffff);
pub const GREASE: S = painted(STEEL_RUSTY, 0x2c2e30);

/// a tyre lying flat, its middle at y = half its width; `open`: its inside is seen too (the top of a stack, one by itself)
pub fn tyre(m: &mut Mesh, a: At, r: f32, w: f32, n: usize, open: bool, s: S) {
    let (h, i) = (w / 2.0, r * 0.6);
    let a = a.then(At { o: [0.0, h, 0.0], ..HERE });
    let wall = [(i, -h * 0.72), (i + 0.03, -h), (r * 0.86, -h * 1.02), (r, -h * 0.66), (r, h * 0.66), (r * 0.86, h * 1.02), (i + 0.03, h), (i, h * 0.72)];
    if open { m.lathe(a, &wall, n, s, false); m.lathe(a, &[(i, h * 0.72), (i, -h * 0.72)], n, s, false); } else { m.lathe(a, &wall[2..6], n, s, false); }
}
/// a stack of them, none quite over the other
pub fn stack(m: &mut Mesh, x: f32, z: f32, n: usize, r: f32, w: f32, k: u32) {
    for i in 0..n {
        let j = k * 31 + i as u32;
        let (dx, dz) = ((rnd(j) - 0.5) * 0.07, (rnd(j + 500) - 0.5) * 0.07);
        tyre(m, at(x + dx, i as f32 * w * 0.97, z + dz, rnd(j + 900) * TAU), r, w, 14, i + 1 == n, raw(RUBBER, shade(0xffffff, 0.82 + 0.3 * rnd(j + 70))));
    }
}
/// standing on its tread, rolled `turn` about up, half sunk where `down` says
pub fn standing_tyre(m: &mut Mesh, x: f32, z: f32, turn: f32, lean: f32, r: f32, w: f32, down: f32, s: S) {
    let a = leant(x, r - down, z, turn, PI / 2.0 + lean).then(At { o: [0.0, -w / 2.0, 0.0], ..HERE });
    tyre(m, a, r, w, 16, true, s);
}
/// a wheel lying on its side: the tyre and its steel
pub fn wheel(m: &mut Mesh, a: At, r: f32, w: f32) {
    tyre(m, a, r, w, 16, true, raw(RUBBER, 0xf0f0f0));
    m.lathe(a, &[(r * 0.6, w * 0.86), (r * 0.56, w * 0.6), (r * 0.3, w * 0.66), (r * 0.16, w * 0.82), (0.0, w * 0.82)], 14, BARE, false);
}

/// the air compressor: a tank on two wheels and a foot, its motor and pump on top, the belt's guard, the gauge, a coil of hose
pub fn compressor(m: &mut Mesh, a: At, tint: u32) {
    let (paint, l, r) = (painted(STEEL_PAINT, tint), 1.25f32, 0.24f32);
    m.within(a, |m| {
        let y = 0.44;
        m.lathe(At { o: [-l / 2.0, y, 0.0], x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(0.0, -0.09), (r * 0.6, -0.065), (r, 0.03), (r, l - 0.03), (r * 0.6, l + 0.065), (0.0, l + 0.09)], 16, paint, false);
        for z in [-0.2, 0.2] { m.lathe(At { o: [-0.42, 0.14, z - 0.03], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, 1.0], z: [0.0, -1.0, 0.0] }, &[(0.0, 0.0), (0.14, 0.0), (0.14, 0.06), (0.0, 0.06)], 12, raw(RUBBER, 0xffffff), true); }
        m.rod([-0.42, 0.14, -0.22], [-0.42, 0.14, 0.22], 0.015, 5, STEEL_DARK);
        for z in [-0.14, 0.14] { m.beam([0.44, 0.0, z], [0.44, 0.28, z], 0.05, 0.05, GREASE); m.beam([-0.42, 0.14, z], [-0.42, 0.3, z], 0.05, 0.05, GREASE); }
        // the plate, the motor lying on it with its ribs, the pump's two finned heads
        m.bo(at(0.0, y + r - 0.02, 0.0, 0.0), 0.94, 0.035, 0.32, GREASE);
        m.lathe(At { o: [-0.42, y + r + 0.16, 0.0], x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(0.0, 0.0), (0.09, 0.0), (0.13, 0.03), (0.13, 0.3), (0.1, 0.34), (0.0, 0.34)], 12, painted(STEEL_PAINT, 0x3a5a86), false);
        m.bo(at(-0.25, y + r + 0.27, 0.0, 0.0), 0.12, 0.08, 0.1, painted(PLASTIC, 0x24272a));
        m.bo(at(0.24, y + r + 0.01, 0.0, 0.0), 0.24, 0.16, 0.24, GREASE);
        for x in [0.17, 0.32] { for i in 0..4 { m.lathe(at(x, y + r + 0.17 + i as f32 * 0.045, 0.0, 0.0), &[(0.0, 0.0), (0.085, 0.0), (0.085, 0.022), (0.0, 0.022)], 8, BARE, true); } m.lathe(at(x, y + r + 0.16, 0.0, 0.0), &[(0.055, 0.0), (0.055, 0.2)], 8, GREASE, false); }
        // the guard over the belt: round the pump's wheel and the motor's small one, a rim with the wire's dark between, and the wheel seen through it
        let ring = |r0: f32, r1: f32| { let (c0, c1) = ([0.24f32, 0.2f32], [-0.3f32, 0.16f32]); let mut p: Vec<[f32; 2]> = vec![];
            for (c, r, from) in [(c0, r0, -1.5f32), (c1, r1, 1.64)] { for i in 0..8 { let a = from + 3.04 * i as f32 / 7.0; p.push([c[0] + r * a.cos(), c[1] + r * a.sin()]); } } p };
        m.within(At { o: [0.0, y + r + 0.02, -0.2], ..HERE }, |m| { m.plate(&ring(0.2, 0.115), 0.05, painted(STEEL_PAINT, 0xc79a22), painted(STEEL_PAINT, 0xc79a22)); });
        m.within(At { o: [0.0, y + r + 0.02, -0.203], ..HERE }, |m| { m.plate(&ring(0.172, 0.09), 0.004, raw(STEEL_RUSTY, 0x34373a), GREASE); });
        for (x, h, q) in [(0.24f32, 0.2f32, 0.12f32), (-0.3, 0.16, 0.05)] { m.lathe(At { o: [x, y + r + 0.02 + h, -0.204], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, &[(q, 0.0), (q - 0.012, 0.005), (q - 0.03, 0.0)], 14, BARE, false); }
        m.rod([0.56, y + 0.12, 0.0], [0.56, y + 0.32, 0.0], 0.014, 5, BARE);
        m.lathe(At { o: [0.56, y + 0.36, 0.03], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, &[(0.0, 0.0), (0.045, 0.0), (0.045, 0.03), (0.0, 0.034)], 10, raw(PLASTIC, 0xffffff), true);
        // the handle
        m.hose(&[[-0.66, y + 0.06, -0.16], [-0.86, y + 0.26, -0.16], [-0.86, y + 0.26, 0.16], [-0.66, y + 0.06, 0.16]], 0.015, 5, GREASE);
    });
}
/// a hose lying in rings, and its end
pub fn coil(m: &mut Mesh, x: f32, z: f32, r: f32, tint: u32, k: u32) {
    let s = painted(PLASTIC, tint);
    for i in 0..3u32 {
        let (q, n) = (r * (0.86 + 0.14 * rnd(k + i)), 12);
        let (cx, cz) = (x + (rnd(k + i + 9) - 0.5) * 0.08, z + (rnd(k + i + 19) - 0.5) * 0.08);
        let p: Vec<V> = (0..=n).map(|j| { let t = j as f32 / n as f32 * TAU; [cx + q * t.cos(), 0.016 + 0.022 * i as f32, cz + q * t.sin()] }).collect();
        m.hose(&p, 0.013, 4, s);
    }
}

/// a 200 litre drum with its two rings, standing; `cut`: a height it is cut off at and filled with water to near its edge
pub fn drum(m: &mut Mesh, x: f32, z: f32, tint: u32, worn: bool, cut: Option<f32>) {
    let (r, h) = (0.29f32, cut.unwrap_or(0.88)); let s = painted(if worn { STEEL_RUSTY } else { STEEL_PAINT }, tint);
    let mut p = vec![(r + 0.008, 0.0), (r + 0.008, 0.02), (r, 0.03)];
    for y in [0.29, 0.58] { if y < h - 0.06 { p.extend([(r, y - 0.02), (r + 0.014, y), (r, y + 0.02)]); } }
    p.extend([(r, h - 0.03), (r + 0.01, h - 0.018), (r + 0.01, h)]);
    match cut {
        None => { p.extend([(r - 0.012, h), (r - 0.014, h - 0.02), (0.0, h - 0.02)]); m.lathe(at(x, 0.0, z, rnd((x * 91.0) as u32) * TAU), &p, 18, s, false); m.lathe(at(x + 0.17, h - 0.02, z, 0.0), &[(0.03, 0.0), (0.03, 0.014), (0.0, 0.014)], 8, STEEL_DARK, true); }
        Some(_) => { p.extend([(r - 0.006, h), (r - 0.006, h - 0.1)]); m.lathe(at(x, 0.0, z, 0.0), &p, 18, s, false); m.lathe(at(x, h - 0.1, z, 0.0), &[(r - 0.004, 0.0), (0.0, 0.001)], 18, raw(PLASTIC, 0x33423f), true); }
    }
}

/// a bench of timber, its shelf under it
pub fn bench(m: &mut Mesh, a: At, w: f32, d: f32, h: f32, top: S) {
    m.within(a, |m| {
        m.bo(at(0.0, h - 0.045, 0.0, 0.0), w, 0.045, d, top);
        for x in [-1.0, 1.0] { for z in [-1.0, 1.0] { m.bo(at(x * (w / 2.0 - 0.06), 0.0, z * (d / 2.0 - 0.06), 0.0), 0.075, h - 0.045, 0.075, WOOD); } }
        for z in [-1.0, 1.0] { m.bo(at(0.0, h - 0.145, z * (d / 2.0 - 0.05), 0.0), w - 0.12, 0.1, 0.03, WOOD); }
        m.bo(at(0.0, h * 0.28, 0.0, 0.0), w - 0.1, 0.025, d - 0.12, raw(PLYWOOD, 0xe8dcc8));
    });
}
/// a seat of one plank
pub fn form(m: &mut Mesh, a: At, w: f32) {
    m.within(a, |m| { m.bo(at(0.0, 0.41, 0.0, 0.0), w, 0.04, 0.27, WOOD); for x in [-1.0, 1.0] { m.bo(at(x * (w / 2.0 - 0.16), 0.0, 0.0, 0.0), 0.05, 0.41, 0.23, WOOD); } });
}
/// a tin of paint, its lid, a run down its side
pub fn tin(m: &mut Mesh, x: f32, y: f32, z: f32, r: f32, h: f32, paint: u32) {
    m.lathe(at(x, y, z, 0.0), &[(r, 0.0), (r, h), (r * 0.9, h), (r * 0.9, h - 0.012), (0.0, h - 0.012)], 12, S { layer: STEEL, paint: 0.0, tint: 0xe6e6e2, metal: 0.5, glow: 0.0 }, true);
    m.lathe(at(x, y + h * 0.22, z, 0.0), &[(r + 0.003, 0.0), (r + 0.003, h * 0.56)], 12, painted(PLASTIC, paint), false);
}
pub fn bucket(m: &mut Mesh, x: f32, z: f32, tint: u32, full: bool) {
    let s = painted(PLASTIC, tint);
    m.lathe(at(x, 0.0, z, 0.0), &[(0.0, 0.004), (0.105, 0.0), (0.145, 0.26), (0.158, 0.262), (0.158, 0.285), (0.14, 0.285), (0.132, 0.2)], 14, s, false);
    m.lathe(at(x, if full { 0.235 } else { 0.03 }, z, 0.0), &[(if full { 0.138 } else { 0.11 }, 0.0), (0.0, 0.001)], 14, if full { raw(PLASTIC, 0xdfe8ea) } else { s }, true);
    let p: Vec<V> = (0..=6).map(|k| { let t = k as f32 / 6.0 * PI; [x + 0.15 * t.cos(), 0.27 - 0.09 * t.sin(), z - 0.15 - 0.02 * t.sin()] }).collect();
    m.hose(&p, 0.005, 4, BARE);
}

/// a car's door as it comes off for the sprayer (front towards -z), a bonnet, a wing: outlines of no car in particular
pub fn door_skin(m: &mut Mesh, a: At, colour: S) {
    m.within(a, |m| {
        m.plate(&[[-0.52, 0.0], [0.5, 0.0], [0.56, 0.3], [0.54, 0.62], [-0.56, 0.62], [-0.58, 0.2]], 0.05, colour, raw(STEEL, 0x9a9c9e));
        // (the window's frame)
        for (p, q) in [([-0.55, 0.62], [-0.28, 1.0]), ([-0.28, 1.0], [0.42, 1.02]), ([0.42, 1.02], [0.53, 0.62])] { m.beam([p[0], p[1], 0.025], [q[0], q[1], 0.025], 0.03, 0.05, colour); }
        m.bo(at(0.38, 0.5, -0.012, 0.0), 0.14, 0.03, 0.02, BLACK);
    });
}
pub fn bonnet_skin(m: &mut Mesh, a: At, colour: S) {
    m.within(a, |m| m.plate(&[[-0.62, 0.0], [0.62, 0.0], [0.68, 0.7], [0.58, 0.92], [0.3, 0.98], [-0.3, 0.98], [-0.58, 0.92], [-0.68, 0.7]], 0.035, colour, raw(STEEL, 0x9a9c9e)));
}
/// a trestle
pub fn trestle(m: &mut Mesh, a: At, w: f32, h: f32) {
    m.within(a, |m| {
        m.beam([-w / 2.0, h, 0.0], [w / 2.0, h, 0.0], 0.07, 0.05, WOOD);
        for x in [-w / 2.0 + 0.08, w / 2.0 - 0.08] { for z in [-0.24, 0.24] { m.beam([x, 0.0, z], [x, h, z * 0.1], 0.045, 0.035, WOOD); } m.beam([x, h * 0.4, -0.16], [x, h * 0.4, 0.16], 0.04, 0.02, WOOD); }
    });
}
/// a spray gun with its cup, its nose to -z
pub fn gun(m: &mut Mesh, a: At) {
    m.within(a, |m| {
        m.rod([0.0, 0.1, 0.05], [0.0, 0.1, -0.1], 0.016, 8, BARE); m.beam([0.0, 0.1, 0.045], [0.0, -0.02, 0.075], 0.022, 0.03, BARE);
        m.lathe(at(0.0, 0.12, -0.02, 0.0), &[(0.014, 0.0), (0.045, 0.03), (0.045, 0.12), (0.0, 0.125)], 10, BARE, false);
    });
}

/// the pressure washer: an engine on a frame with two wheels, its pump, the lance across its handle
pub fn washer(m: &mut Mesh, a: At) {
    let (y, f) = (painted(STEEL_PAINT, 0xe0a91a), painted(STEEL_PAINT, 0x26282b));
    m.within(a, |m| {
        for x in [-0.25, 0.25] { m.hose(&[[x, 0.12, -0.34], [x, 0.14, 0.3], [x, 0.9, 0.44]], 0.016, 6, f); }
        m.rod([-0.25, 0.9, 0.44], [0.25, 0.9, 0.44], 0.016, 6, f); m.rod([-0.25, 0.55, 0.375], [0.25, 0.55, 0.375], 0.012, 5, f); m.rod([-0.25, 0.12, -0.34], [0.25, 0.12, -0.34], 0.016, 6, f);
        for x in [-0.33, 0.27] { m.lathe(At { o: [x, 0.145, 0.2], x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(0.0, 0.0), (0.09, 0.0), (0.145, 0.006), (0.145, 0.06), (0.09, 0.066), (0.0, 0.066)], 14, raw(RUBBER, 0xffffff), true); }
        m.bo(at(0.0, 0.14, 0.02, 0.0), 0.5, 0.025, 0.56, f);
        m.bo(at(0.02, 0.165, 0.06, 0.0), 0.34, 0.24, 0.32, painted(STEEL_PAINT, 0x2f3236));
        m.bo(at(0.02, 0.4, 0.06, 0.0), 0.38, 0.13, 0.3, y);
        m.lathe(at(0.02, 0.53, 0.06, 0.0), &[(0.03, 0.0), (0.035, 0.02), (0.0, 0.024)], 8, BLACK, true);
        m.lathe(At { o: [0.19, 0.28, 0.06], x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(0.13, 0.0), (0.12, 0.05), (0.0, 0.055)], 12, BLACK, false);
        m.bo(at(-0.06, 0.165, -0.2, 0.0), 0.22, 0.16, 0.16, metal(STEEL, 0xc9a25a, 0.7));
        m.rod([-0.3, 0.72, 0.4], [0.44, 0.66, 0.36], 0.012, 5, BARE); m.rod([0.28, 0.67, 0.37], [0.44, 0.655, 0.36], 0.02, 6, BLACK);
        m.hose(&[[-0.06, 0.25, -0.28], [-0.3, 0.12, -0.45], [-0.5, 0.02, -0.5], [-0.72, 0.016, -0.36]], 0.012, 5, BLACK);
    });
}

/// an engine: the block with its ribs, the head, the cover, a pulley and its belt, the manifold, the sump
pub fn engine(m: &mut Mesh, a: At) {
    let iron = S { layer: RUST, paint: 0.0, tint: 0x8f8a86, metal: 0.5, glow: 0.0 };
    m.within(a, |m| {
        m.bo(at(0.0, 0.0, 0.0, 0.0), 0.4, 0.14, 0.24, GREASE);
        m.bo(at(0.0, 0.14, 0.0, 0.0), 0.52, 0.28, 0.3, iron);
        for x in [-0.18, -0.06, 0.06, 0.18] { m.bo(at(x, 0.17, -0.15, 0.0), 0.05, 0.22, 0.04, iron); }
        m.bo(at(0.0, 0.42, 0.0, 0.0), 0.5, 0.12, 0.26, metal(STEEL, 0xb5b8ba, 0.7));
        m.bo(at(0.0, 0.54, 0.0, 0.0), 0.46, 0.07, 0.17, painted(STEEL_PAINT, 0x8b1f1a));
        for (y, r) in [(0.12, 0.09), (0.36, 0.06), (0.46, 0.07)] { m.lathe(At { o: [-0.26, y, 0.0], x: [0.0, 0.0, -1.0], y: [-1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(r, 0.0), (r, 0.03), (r * 0.4, 0.035), (0.0, 0.05)], 12, BARE, true); }
        for s in [-1.0, 1.0] { m.beam([-0.275, 0.12, s * 0.085], [-0.275, 0.46, s * 0.066], 0.008, 0.02, raw(RUBBER, 0xffffff)); }
        for x in [-0.17, -0.05, 0.07, 0.19] { m.hose(&[[x, 0.47, -0.12], [x, 0.46, -0.22], [0.02 + x * 0.4, 0.34, -0.25]], 0.02, 6, raw(RUST, 0xffffff)); }
        m.lathe(at(0.12, 0.2, 0.15, 0.0).then(At { o: [0.0; 3], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, 1.0], z: [0.0, -1.0, 0.0] }), &[(0.045, 0.0), (0.045, 0.1), (0.0, 0.1)], 10, painted(STEEL_PAINT, 0x2f5fa8), true);
    });
}
/// the frame it hangs or stands in: two legs each end, a beam, the chain block and its hook
pub fn gantry(m: &mut Mesh, a: At, w: f32, h: f32) {
    let s = painted(STEEL_RUSTY, 0x9c4a24);
    m.within(a, |m| {
        m.beam([-w / 2.0 - 0.1, h, 0.0], [w / 2.0 + 0.1, h, 0.0], 0.09, 0.13, s);
        for x in [-w / 2.0, w / 2.0] {
            for z in [-0.62, 0.62] { m.beam([x, 0.05, z], [x, h - 0.04, z * 0.08], 0.06, 0.06, s); m.bo(at(x, 0.0, z, 0.0), 0.16, 0.05, 0.16, STEEL_DARK); }
            m.beam([x, 0.55, -0.52], [x, 0.55, 0.52], 0.05, 0.05, s);
        }
        // (the block on its trolley, the two falls of chain, the hand chain)
        m.bo(at(0.0, h - 0.34, 0.0, 0.0), 0.2, 0.22, 0.17, painted(STEEL_PAINT, 0xd33a22)); m.beam([0.0, h - 0.13, 0.0], [0.0, h - 0.06, 0.0], 0.04, 0.03, STEEL_DARK);
        for x in [-0.03, 0.03] { m.rod([x, h - 0.34, 0.0], [x, h - 1.15, 0.0], 0.008, 4, BARE); }
        m.lathe(at(0.0, h - 1.28, 0.0, 0.0), &[(0.0, 0.0), (0.035, 0.02), (0.04, 0.1), (0.0, 0.13)], 8, STEEL_DARK, false);
        for x in [0.12, 0.16] { m.rod([x, h - 0.28, 0.06], [x, h - 1.75, 0.08], 0.006, 4, BARE); }
    });
}
/// the welder's two bottles on their trolley
pub fn bottles(m: &mut Mesh, a: At) {
    m.within(a, |m| {
        let f = painted(STEEL_PAINT, 0x2f5fa8);
        for (x, h, c) in [(-0.13, 1.4, 0x22252a), (0.14, 1.12, 0x7a1f22)] {
            m.lathe(at(x, 0.1, 0.0, 0.0), &[(0.11, 0.0), (0.115, 0.02), (0.115, h - 0.16), (0.08, h - 0.05), (0.035, h), (0.035, h + 0.06), (0.0, h + 0.06)], 14, painted(STEEL_PAINT, c), false);
            m.lathe(at(x, 0.1 + h + 0.06, 0.0, 0.0), &[(0.02, 0.0), (0.02, 0.05), (0.04, 0.055), (0.04, 0.075), (0.0, 0.08)], 8, metal(STEEL, 0xd7b25c, 0.7), true);
        }
        m.bo(at(0.0, 0.07, 0.0, 0.0), 0.56, 0.03, 0.3, f);
        for x in [-0.27, 0.27] { m.hose(&[[x, 0.08, 0.12], [x, 1.1, 0.16], [x * 0.9, 1.3, 0.3]], 0.014, 5, f); }
        m.rod([-0.25, 1.3, 0.3], [0.25, 1.3, 0.3], 0.014, 5, f); for y in [0.5, 0.95] { m.beam([-0.27, y, -0.12], [0.27, y, -0.12], 0.02, 0.008, f); }
        for x in [-0.33, 0.27] { m.lathe(At { o: [x, 0.12, 0.14], x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0] }, &[(0.0, 0.0), (0.12, 0.0), (0.12, 0.05), (0.0, 0.05)], 12, raw(RUBBER, 0xffffff), true); }
    });
}
/// a low trolley jack
pub fn jack(m: &mut Mesh, a: At) {
    let r = painted(STEEL_PAINT, 0xb02018);
    m.within(a, |m| {
        for x in [-0.12, 0.12] { m.beam([x, 0.09, -0.3], [x, 0.11, 0.32], 0.03, 0.09, r); }
        m.beam([0.0, 0.12, 0.25], [0.0, 0.22, -0.2], 0.07, 0.05, r); m.lathe(at(0.0, 0.22, -0.2, 0.0), &[(0.05, 0.0), (0.05, 0.03), (0.0, 0.03)], 10, STEEL_DARK, true);
        m.rod([0.0, 0.14, 0.28], [0.0, 0.85, 0.75], 0.014, 5, BARE); m.rod([-0.13, 0.05, -0.28], [0.13, 0.05, -0.28], 0.05, 8, STEEL_DARK); m.rod([-0.13, 0.045, 0.28], [0.13, 0.045, 0.28], 0.045, 8, STEEL_DARK);
    });
}
/// a vice on a bench's edge
pub fn vice(m: &mut Mesh, a: At) { m.within(a, |m| { let s = painted(STEEL_PAINT, 0x2f5fa8); m.bo(HERE, 0.14, 0.06, 0.16, s); m.bo(at(0.0, 0.06, 0.05, 0.0), 0.13, 0.1, 0.06, s); m.bo(at(0.0, 0.06, -0.07, 0.0), 0.13, 0.1, 0.05, s); m.rod([0.0, 0.09, -0.24], [0.0, 0.09, 0.0], 0.014, 6, BARE); m.rod([-0.08, 0.09, -0.23], [0.08, 0.09, -0.23], 0.007, 4, BARE); }); }
/// spanners and a hammer on a painted board
pub fn tools(m: &mut Mesh, a: At, w: f32, h: f32) {
    m.within(a, |m| {
        m.bo(HERE, w, h, 0.025, painted(WOOD_PAINTED, 0xd9d2bd));
        let n = (w / 0.14) as usize;
        for i in 0..n {
            let (x, l) = (-w / 2.0 + 0.1 + i as f32 * 0.14, 0.16 + 0.26 * i as f32 / n as f32);
            m.beam([x, h - 0.1, -0.02], [x, h - 0.1 - l, -0.02], 0.018, 0.008, BARE); m.bo(at(x, h - 0.12, -0.02, 0.0), 0.045, 0.04, 0.01, BARE); m.bo(at(x, h - 0.13 - l, -0.02, 0.0), 0.045, 0.04, 0.01, BARE);
        }
        m.beam([w * 0.1, 0.22, -0.025], [w * 0.1 + 0.34, 0.24, -0.025], 0.025, 0.02, WOOD); m.bo(at(w * 0.1 + 0.34, 0.18, -0.03, 0.0), 0.045, 0.12, 0.04, STEEL_DARK);
        m.rod([-w * 0.3, 0.3, -0.03], [-w * 0.3 + 0.36, 0.3, -0.03], 0.008, 4, BARE);
    });
}

/// the charger at the end of a pump island: 0.44 m wide, 0.3 deep, 1.65 high, its cable in a loop on each side, its green light
pub fn charger(m: &mut Mesh) {
    let (w, d) = (0.44, 0.3); let body = painted(PLASTIC, 0xe9ecec); let green = S { layer: PLASTIC, paint: 1.0, tint: 0x1fb25a, metal: 0.0, glow: 0.55 };
    m.bo(HERE, w + 0.06, 0.07, d + 0.06, STEEL_DARK);
    m.bo(at(0.0, 0.07, 0.0, 0.0), w, 1.45, d, body); m.bo(at(0.0, 1.52, 0.0, 0.0), w + 0.03, 0.05, d + 0.03, painted(PLASTIC, 0x23272a));
    m.bo(at(0.0, 1.57, 0.0, 0.0), w - 0.06, 0.035, d - 0.06, green);
    for s in [0.0f32, PI] {
        m.within(at(0.0, 0.0, 0.0, s), |m| {
            let z = -d / 2.0 - 0.006;
            m.bo(at(0.0, 1.14, z, 0.0), 0.3, 0.24, 0.012, painted(PLASTIC, 0x10161a)); m.bo(at(0.0, 1.19, z - 0.004, 0.0), 0.24, 0.03, 0.012, S { glow: 0.9, ..green }); m.bo(at(-0.05, 1.26, z - 0.004, 0.0), 0.14, 0.05, 0.012, S { layer: PLASTIC, paint: 1.0, tint: 0xdff5e8, metal: 0.0, glow: 0.8 });
            m.bo(at(0.0, 0.36, z, 0.0), 0.3, 0.5, 0.01, green);
            // (the bolt: two slanted bars, white)
            let bolt = painted(PLASTIC, 0xffffff); m.beam([0.05, 0.78, z - 0.008], [-0.045, 0.6, z - 0.008], 0.008, 0.05, bolt); m.beam([0.045, 0.62, z - 0.008], [-0.05, 0.44, z - 0.008], 0.008, 0.05, bolt);
        });
        m.within(at(0.0, 0.0, 0.0, s), |m| {
            m.bo(at(w / 2.0 + 0.03, 0.96, 0.0, 0.0), 0.06, 0.13, 0.09, BLACK); m.beam([w / 2.0 + 0.1, 1.02, 0.0], [w / 2.0 + 0.1, 0.88, -0.05], 0.045, 0.05, BLACK);
            let p: Vec<V> = (0..=9).map(|k| { let t = k as f32 / 9.0; [w / 2.0 + 0.09 - 0.07 * t, 0.88 - 0.72 * (1.0 - (2.0 * t - 1.0).powi(2)), -0.05 + 0.12 * t] }).collect();
            m.hose(&p, 0.014, 6, BLACK);
        });
    }
}
