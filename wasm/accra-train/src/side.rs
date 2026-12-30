//! What stands along a railway (Kobina, 29 Dec 2026: "adding vehicle crossings and other infra"; docs/research/railways 02, 03): the barriers and lights of a level crossing,
//! its signs, posts and blocks, buffer stops, signals, boards, cabinets, and platforms laid along the line. Each piece is one model a size and a level, made once and
//! placed many times (src/rail/side.ts); a platform follows its line, so it is its own.
//! Axes: x ahead (a boom's way, or the way a face looks), y to its left, z up from the ground. Part 1 turns about y at PIVOT (a boom), 2 at ARM (a semaphore's arm).
use crate::solid::{Solid, V3};
use crate::way::RailWay;
use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::*;

pub const PIVOT: f32 = 1.05; pub const ARM: f32 = 5.6;
/// paints (src/rail/side.ts PAINT)
#[rustfmt::skip]
mod id { pub const GALV: u8 = 0; pub const WHITE: u8 = 1; pub const RED: u8 = 2; pub const BLACK: u8 = 3; pub const GREY: u8 = 4; pub const CONC: u8 = 5; pub const YELLOW: u8 = 6; pub const RUST: u8 = 7; pub const WOOD: u8 = 8;
    pub const LAMP_A: u8 = 9; pub const LAMP_B: u8 = 10; pub const LAMP_GREEN: u8 = 11; pub const LAMP_AMBER: u8 = 12; pub const LAMP_RED: u8 = 13; pub const TEXT: u8 = 14; pub const TEXT_YELLOW: u8 = 15; pub const MAROON: u8 = 16; pub const TUBE: u8 = 17;
    pub const WALL: u8 = 18; pub const BLUE: u8 = 19; pub const LAMP_TIP: u8 = 20; }
use id::*;
pub mod kind { pub const BOOM: u32 = 0; pub const HAND: u32 = 1; pub const LIGHTS: u32 = 2; pub const WARN: u32 = 3; pub const STOP: u32 = 4; pub const BOLLARD: u32 = 5; pub const BLOCK: u32 = 6; pub const BUFFER: u32 = 7; pub const BUFFER_OLD: u32 = 8;
    pub const SIGNAL: u32 = 9; pub const SEMAPHORE: u32 = 10; pub const KM: u32 = 11; pub const SPEED: u32 = 12; pub const WHISTLE: u32 = 13; pub const NOTICE: u32 = 14; pub const NAME: u32 = 15; pub const CABINET: u32 = 16; pub const HUT: u32 = 17; pub const LAMP: u32 = 18; }

fn round(s: &mut Solid, c: V3, r: f32, out: f32, id: u8) { s.lathe(c, [1.0, 0.0, 0.0], &[[0.0, 0.0], [0.0, r], [out, r], [out, 0.0]], id); }
/// a flat sign facing ahead: its outline (across: + to the reader's left, up), its thickness behind
fn sign(s: &mut Solid, o: V3, q: &[[f32; 2]], t: f32, id: u8) { let f: Vec<V3> = q.iter().map(|p| [o[0], o[1] - p[0], o[2] + p[1]]).collect(); let mut b: Vec<V3> = f.iter().map(|p| [p[0] - t, p[1], p[2]]).collect();
    // (counter-clockwise from ahead: the reader's right is +y, so an outline drawn towards the left turns the other way)
    let f2: Vec<V3> = f.iter().rev().copied().collect(); let ccw = area(q) < 0.0; if ccw { s.face(&f, id); } else { s.face(&f2, id); b.reverse(); } if t > 0.0 { let r: Vec<V3> = b.iter().rev().copied().collect(); s.face(&r, GALV); } }
fn area(q: &[[f32; 2]]) -> f32 { (0..q.len()).map(|i| { let (a, b) = (q[i], q[(i + 1) % q.len()]); a[0] * b[1] - b[0] * a[1] }).sum() }
fn ngon(n: usize, r: f32, from: f32) -> Vec<[f32; 2]> { (0..n).map(|k| { let a = from + TAU * k as f32 / n as f32; [r * a.cos(), r * a.sin()] }).collect() }
fn board(s: &mut Solid, o: V3, w: f32, h: f32, id: u8, both: bool) {
    s.picture([[o[0], o[1] - w * 0.5, o[2]], [o[0], o[1] + w * 0.5, o[2]], [o[0], o[1] + w * 0.5, o[2] + h], [o[0], o[1] - w * 0.5, o[2] + h]], id, [0, 0, 255, 255]);
    let x = o[0] - 0.03; if both { s.picture([[x, o[1] + w * 0.5, o[2]], [x, o[1] - w * 0.5, o[2]], [x, o[1] - w * 0.5, o[2] + h], [x, o[1] + w * 0.5, o[2] + h]], id, [0, 0, 255, 255]); }
    s.cuboid([x + if both { 0.002 } else { 0.0 }, o[1] - w * 0.5 - 0.012, o[2] - 0.012], [o[0] - 0.002, o[1] + w * 0.5 + 0.012, o[2] + h + 0.012], 0.004, GALV);
}
fn banded(s: &mut Solid, a: V3, b: V3, r: f32, n: usize, one: u8, two: u8) { for k in 0..n { let t = |k: usize| { let u = k as f32 / n as f32; [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u] }; s.rod(t(k), t(k + 1), r, if k % 2 == 0 { one } else { two }); } }

/// a piece: `size` its boom's length (m) where it has one; `level` 0 near, 1 far
pub fn piece(k: u32, size: f32, level: u32) -> Solid {
    let near = level == 0; let mut s = Solid::new(if near { 22 } else { 6 }); let s = &mut s;
    match k {
        kind::BOOM => {
            // a machine's cabinet on its concrete foot, the boom of banded tube with a lamp at its tip, weights behind the pivot
            s.cuboid([-0.45, -0.38, -0.3], [0.45, 0.38, 0.1], 0.02, CONC); s.cuboid([-0.19, -0.02, 0.1], [0.19, 0.32, 1.28], 0.02, GREY); s.cuboid([-0.21, -0.04, 1.28], [0.21, 0.34, 1.33], 0.012, GREY);
            if near { s.cuboid([-0.15, 0.318, 0.24], [0.15, 0.328, 1.1], 0.004, GREY); s.cuboid([0.10, 0.326, 0.66], [0.125, 0.345, 0.76], 0.004, BLACK); s.bolts([0.0, 0.10, 0.10], 0.0, 0.0, 0, 0.0, GALV); for x in [-0.36, 0.36] { for y in [-0.28, 0.3] { s.rod([x, y, 0.1], [x, y, 0.14], 0.014, GALV); } } }
            s.part = 1; s.rod([0.0, -0.14, PIVOT], [0.0, 0.0, PIVOT], 0.07, GALV); s.cuboid([-0.72, -0.12, PIVOT - 0.055], [0.42, -0.06, PIVOT + 0.055], 0.008, GALV); s.cuboid([-0.86, -0.2, PIVOT - 0.17], [-0.46, 0.0, PIVOT + 0.13], 0.02, BLACK);
            let n = ((size - 0.3) / 0.5).round().max(2.0) as usize; banded(s, [0.3, -0.09, PIVOT], [size, -0.09, PIVOT], 0.045, n, WHITE, RED); s.rod([size, -0.09, PIVOT], [size + 0.03, -0.09, PIVOT], 0.055, BLACK); round(s, [size + 0.03, -0.09, PIVOT], 0.035, 0.03, LAMP_TIP);
            if near && size > 4.0 { let n = (size / 0.45) as usize; for k in 1..n { let x = 0.45 * k as f32 + 0.3; s.rod([x, -0.09, PIVOT - 0.045], [x, -0.09, PIVOT - 0.5], 0.008, GALV); } s.rod([0.7, -0.09, PIVOT - 0.5], [0.3 + 0.45 * (n as f32 - 1.0), -0.09, PIVOT - 0.5], 0.012, GALV); }
        }
        kind::HAND => {
            // Circle's: two tubes a hand apart with a bolt through, a banded pipe between them, a white board with red rings, a brace of bar, all on a concrete foot
            s.cuboid([-0.28, -0.24, -0.3], [0.28, 0.24, 0.14], 0.03, CONC); for y in [-0.12, 0.12] { s.rod([0.0, y, 0.1], [0.0, y, 1.32], 0.038, GALV); } s.rod([0.0, -0.19, PIVOT], [0.0, 0.19, PIVOT], 0.014, RUST); s.rod([-0.36, 0.0, 0.0], [0.0, 0.0, 0.92], 0.011, RUST);
            s.part = 1; let n = (size / 0.6).round().max(2.0) as usize; banded(s, [-0.6, 0.0, PIVOT], [size, 0.0, PIVOT], 0.034, n, RED, WHITE); s.cuboid([-0.78, -0.13, PIVOT - 0.16], [-0.5, 0.13, PIVOT + 0.12], 0.03, CONC);
            let m = [size * 0.5, 0.0, PIVOT]; for y in [-0.05f32, 0.05] { let f = y.signum(); s.lathe([m[0], y, m[2]], [0.0, f, 0.0], &[[0.0, 0.26], [0.006, 0.26], [0.006, 0.19]], RED); s.lathe([m[0], y, m[2]], [0.0, f, 0.0], &[[0.006, 0.19], [0.006, 0.08]], WHITE); s.lathe([m[0], y, m[2]], [0.0, f, 0.0], &[[0.006, 0.08], [0.006, 0.0]], RED); }
        }
        kind::LIGHTS => {
            // a post with two red lamps side by side on a black board, the white cross over them, a bell on top
            s.cuboid([-0.25, -0.25, -0.3], [0.25, 0.25, 0.08], 0.02, CONC); s.rod([0.0, 0.0, 0.0], [0.0, 0.0, 3.05], 0.05, GALV); let o = [0.07, 0.0, 2.05];
            let b: Vec<[f32; 2]> = (0..20).map(|k| { let a = PI * 0.5 + TAU * k as f32 / 20.0 + 0.1; let c = a.cos(); [0.23 * c.signum() + 0.2 * c, 0.2 * a.sin()] }).collect(); sign(s, o, &b, 0.02, BLACK);
            for (y, l) in [(-0.23f32, LAMP_A), (0.23, LAMP_B)] { s.lathe([0.07, y, 2.05], [1.0, 0.0, 0.0], &[[0.0, 0.125], [0.03, 0.125], [0.03, 0.105], [0.02, 0.105]], BLACK); round(s, [0.072, y, 2.05], 0.105, 0.012, l);
                if near { for k in 0..9 { let (a, c) = (PI * k as f32 / 9.0, PI * (k + 1) as f32 / 9.0); let p = |t: f32, x: f32| [x, y + 0.135 * t.cos(), 2.05 + 0.135 * t.sin()]; s.face(&[p(a, 0.08), p(c, 0.08), p(c, 0.3), p(a, 0.3)], BLACK); s.face(&[p(a, 0.3), p(c, 0.3), p(c, 0.08), p(a, 0.08)], BLACK); } } }
            for t in [0.62f32, -0.62] { let (c, d) = (t.cos(), t.sin()); let q = |u: f32, w: f32| [u * c - w * d, u * d + w * c]; let x = if t > 0.0 { 0.075 } else { 0.068 }; sign(s, [x, 0.0, 2.72], &[q(-0.6, -0.07), q(0.6, -0.07), q(0.6, 0.07), q(-0.6, 0.07)], 0.006, WHITE); for e in [-1.0f32, 1.0] { let (a, b) = ((e * 0.42).min(e * 0.6), (e * 0.42).max(e * 0.6)); sign(s, [x + 0.003, 0.0, 2.72], &[q(a, -0.07), q(b, -0.07), q(b, 0.07), q(a, 0.07)], 0.0, RED); } }
            s.lathe([0.0, 0.0, 3.05], [0.0, 0.0, 1.0], &[[0.0, 0.02], [0.03, 0.11], [0.09, 0.09], [0.12, 0.0]], BLACK);
        }
        kind::WARN => {
            // the Ghana warning sign: a red border on white, a gate in it
            s.rod([0.0, 0.0, -0.3], [0.0, 0.0, 3.0], 0.038, GALV); let o = [0.045, 0.0, 2.42]; let t = |r: f32| -> Vec<[f32; 2]> { ngon(3, r, PI * 0.5) }; sign(s, o, &t(0.52), 0.004, RED); sign(s, [0.047, 0.0, 2.42], &t(0.385), 0.0, WHITE);
            let mut bar = |a: f32, b: f32, c: f32, d: f32| sign(s, [0.049, 0.0, 2.42], &[[a, b], [c, b], [c, d], [a, d]], 0.0, BLACK); for x in [-0.17f32, -0.085, 0.0, 0.085, 0.17] { bar(x - 0.014, -0.14, x + 0.014, if x == 0.0 { 0.1 } else { 0.06 }); } bar(-0.2, -0.105, 0.2, -0.077); bar(-0.2, 0.005, 0.2, 0.033);
        }
        kind::STOP => { s.rod([0.0, 0.0, -0.3], [0.0, 0.0, 2.75], 0.038, GALV); let o = [0.045, 0.0, 2.32]; sign(s, o, &ngon(8, 0.40, PI / 8.0), 0.004, WHITE); sign(s, [0.047, 0.0, 2.32], &ngon(8, 0.375, PI / 8.0), 0.0, RED); let (w, h, x) = (0.31, 0.155, 0.05); s.picture([[x, -w, 2.32 - h * 0.5], [x, w, 2.32 - h * 0.5], [x, w, 2.32 + h * 0.5], [x, -w, 2.32 + h * 0.5]], RED | 128, [0, 0, 255, 255]); }
        kind::BOLLARD => { banded(s, [0.0, 0.0, -0.05], [0.0, 0.0, 1.0], 0.057, 5, BLACK, WHITE); s.lathe([0.0, 0.0, 1.0], [0.0, 0.0, 1.0], &[[0.0, 0.057], [0.03, 0.035], [0.04, 0.0]], BLACK); }
        kind::BLOCK => { s.cuboid([-0.24, -0.24, -0.1], [0.24, 0.24, 0.45], 0.03, CONC); s.cuboid([-0.243, -0.243, 0.28], [0.243, 0.243, 0.38], 0.004, WHITE); }
        kind::BUFFER => {
            // rails bent up into two frames, braced behind, a red and white beam across at the couplers' height with two pads (from the rails' top; ahead: towards the train)
            for y in [-0.75f32, 0.75] { s.tube(&[[0.6, y, -0.02], [0.35, y, 0.05], [0.12, y, 0.3], [0.0, y, 0.7], [0.0, y, 1.32]], 0.055, RUST); s.rod([0.0, y, 1.2], [-1.7, y, -0.05], 0.055, RUST); s.rod([-0.85, y, 0.0], [0.0, y, 0.62], 0.04, RUST); s.cuboid([-1.85, y - 0.12, -0.12], [-1.5, y + 0.12, -0.02], 0.01, RUST); }
            s.rod([-1.6, -0.75, 0.03], [-1.6, 0.75, 0.03], 0.04, RUST); for k in 0..6 { let y = -1.2 + 0.4 * k as f32; s.cuboid([0.04, y, 0.86], [0.2, y + 0.4, 1.18], 0.006, if k % 2 == 0 { RED } else { WHITE }); }
            for y in [-0.88f32, 0.88] { s.lathe([0.2, y, 1.02], [1.0, 0.0, 0.0], &[[0.0, 0.11], [0.12, 0.11], [0.12, 0.2], [0.16, 0.2], [0.17, 0.0]], BLACK); } round(s, [0.12, 0.0, 1.4], 0.1, 0.05, LAMP_RED); s.cuboid([0.02, -0.12, 1.18], [0.12, 0.12, 1.52], 0.01, BLACK);
        }
        kind::BUFFER_OLD => { for k in 0..3 { let z = -0.3 + 0.42 * k as f32; for j in 0..2 { let x = -0.55 + 0.27 * j as f32; s.cuboid([x, -1.05, z], [x + 0.24, 1.05, z + 0.4], 0.02, WOOD); } } for y in [-0.62f32, 0.62] { s.cuboid([-1.0, y - 0.06, -0.5], [-0.58, y + 0.06, 1.25], 0.01, RUST); s.cuboid([0.0, y - 0.05, -0.5], [0.09, y + 0.05, 1.18], 0.01, RUST); } for k in 0..5 { let y = -1.0 + 0.4 * k as f32; s.cuboid([-0.012, y, 0.62], [0.012, y + 0.4, 0.86], 0.0, if k % 2 == 0 { RED } else { WHITE }); } }
        kind::SIGNAL => {
            // the new line's: a galvanised post, a black head of three lamps under hoods, a ladder and a hoop behind, a number plate
            s.cuboid([-0.4, -0.4, -0.3], [0.4, 0.4, 0.15], 0.02, CONC); s.rod([0.0, 0.0, 0.1], [0.0, 0.0, 4.9], 0.07, GALV); let q: Vec<[f32; 2]> = [(0.24, -0.62), (0.3, -0.5), (0.3, 0.5), (0.24, 0.62), (-0.24, 0.62), (-0.3, 0.5), (-0.3, -0.5), (-0.24, -0.62)].map(|p| [p.0, p.1]).to_vec(); sign(s, [0.14, 0.0, 4.3], &q, 0.02, BLACK); s.cuboid([0.0, -0.15, 3.82], [0.13, 0.15, 4.78], 0.01, BLACK);
            for (z, l) in [(4.66f32, LAMP_GREEN), (4.3, LAMP_AMBER), (3.94, LAMP_RED)] { round(s, [0.142, 0.0, z], 0.095, 0.012, l); if near { for k in 0..10 { let (a, c) = (-0.35 + (PI + 0.7) * k as f32 / 10.0, -0.35 + (PI + 0.7) * (k + 1) as f32 / 10.0); let p = |t: f32, x: f32| [x, 0.115 * t.cos(), z + 0.115 * t.sin()]; s.face(&[p(a, 0.14), p(c, 0.14), p(c, 0.4), p(a, 0.4)], BLACK); s.face(&[p(a, 0.4), p(c, 0.4), p(c, 0.14), p(a, 0.14)], BLACK); } } }
            for y in [-0.17f32, 0.17] { s.rod([-0.34, y, 0.15], [-0.34, y, 4.7], 0.018, GALV); } if near { for k in 0..15 { let z = 0.4 + 0.29 * k as f32; s.rod([-0.34, -0.17, z], [-0.34, 0.17, z], 0.011, GALV); } } for z in [1.5f32, 3.4] { s.rod([-0.34, 0.0, z], [0.0, 0.0, z], 0.015, GALV); }
            board(s, [0.085, 0.0, 2.7], 0.52, 0.2, TEXT, false);
        }
        kind::SEMAPHORE => {
            // near Tema: a slim post, a red arm with a white band, its spectacle and lamp, a ladder, a concrete foot
            s.cuboid([-0.45, -0.45, -0.3], [0.45, 0.45, 0.22], 0.03, CONC); s.lathe([0.0, 0.0, 0.2], [0.0, 0.0, 1.0], &[[0.0, 0.1], [6.0, 0.06], [6.05, 0.1], [6.2, 0.0]], WHITE); for y in [-0.17f32, 0.17] { s.rod([-0.32, y, 0.2], [-0.12, y, 5.4], 0.016, BLACK); } if near { for k in 0..17 { let z = 0.5 + 0.29 * k as f32; let x = -0.32 + 0.2 * (z - 0.2) / 5.2; s.rod([x, -0.17, z], [x, 0.17, z], 0.01, BLACK); } }
            s.rod([0.1, 0.05, 0.9], [0.1, 0.05, ARM - 0.1], 0.008, BLACK); s.cuboid([-0.02, 0.1, ARM - 0.12], [0.14, 0.26, ARM + 0.12], 0.01, BLACK); round(s, [0.14, 0.18, ARM], 0.06, 0.02, LAMP_TIP);
            s.part = 2; s.rod([0.06, 0.0, ARM], [0.2, 0.0, ARM], 0.03, BLACK); let x = 0.17; sign(s, [x, 0.0, ARM], &[[0.05, -0.1], [1.0, -0.14], [1.0, 0.14], [0.05, 0.1]], 0.01, RED); sign(s, [x + 0.003, 0.0, ARM], &[[0.76, -0.13], [0.86, -0.134], [0.86, 0.134], [0.76, 0.13]], 0.0, WHITE); sign(s, [x, 0.0, ARM], &[[-0.3, -0.12], [0.06, -0.1], [0.06, 0.1], [-0.3, 0.12]], 0.01, BLACK);
        }
        kind::KM => { s.cuboid([-0.08, -0.14, -0.3], [0.08, 0.14, 0.75], 0.02, CONC); board(s, [0.112, 0.0, 0.42], 0.27, 0.2, TEXT, false); board(s, [-0.082, 0.0, 0.42], 0.27, 0.2, TEXT, true); }
        kind::SPEED | kind::WHISTLE => { s.rod([0.0, 0.0, -0.3], [0.0, 0.0, 2.35], 0.032, GALV); board(s, [0.05, 0.0, 1.78], 0.56, 0.5, if k == kind::SPEED { TEXT_YELLOW } else { TEXT }, false); }
        kind::NOTICE => { for y in [-0.42f32, 0.42] { s.rod([0.0, y, -0.3], [0.0, y, 1.95], 0.032, YELLOW); } board(s, [0.05, 0.0, 1.2], 1.1, 0.62, TEXT, false); }
        kind::NAME => { for y in [-1.05f32, 1.05] { s.rod([0.0, y, -0.3], [0.0, y, 2.5], 0.045, GALV); } board(s, [0.065, 0.0, 1.7], 2.5, 0.56, TEXT, true); }
        kind::CABINET => { s.cuboid([-0.42, -0.72, -0.3], [0.42, 0.72, 0.16], 0.02, CONC); s.cuboid([-0.32, -0.62, 0.16], [0.32, 0.62, 1.5], 0.015, GREY); s.cuboid([-0.38, -0.68, 1.5], [0.38, 0.68, 1.56], 0.01, GREY); if near { for y in [-0.6f32, 0.02] { s.cuboid([0.318, y, 0.22], [0.332, y + 0.58, 1.45], 0.004, GREY); for k in 0..6 { let z = 1.18 + 0.03 * k as f32; s.cuboid([0.33, y + 0.12, z], [0.339, y + 0.46, z + 0.012], 0.0, BLACK); } } s.cuboid([0.33, -0.09, 0.76], [0.36, -0.06, 0.9], 0.004, BLACK); } }
        kind::HUT => {
            // the keeper's: rendered block walls, a sheet roof leaning back, a door and a barred window
            s.cuboid([-1.35, -1.15, -0.3], [1.35, 1.15, 0.12], 0.02, CONC); s.cuboid([-1.2, -1.0, 0.12], [1.2, 1.0, 2.35], 0.01, WALL); let r = |x: f32, z: f32| [[x, 1.35, z], [x, -1.35, z]]; let (a, b) = (r(1.7, 2.62), r(-1.5, 2.3)); s.face(&[a[0], b[0], b[1], a[1]], MAROON); s.face(&[a[1], b[1], b[0], a[0]], GALV); s.face(&[[1.2, 1.0, 2.35], [1.2, -1.0, 2.35], [1.2, -1.0, 2.57], [1.2, 1.0, 2.57]], WALL); for y in [-1.0f32, 1.0] { let q = [[1.2, y, 2.35], [1.2, y, 2.57], [-1.2, y, 2.33], [-1.2, y, 2.3]]; let e: Vec<V3> = if y < 0.0 { q.iter().rev().copied().collect() } else { q.to_vec() }; s.face(&e, WALL); }
            s.cuboid([1.19, 0.05, 0.12], [1.23, 0.85, 2.05], 0.005, BLUE); s.cuboid([1.19, -0.75, 1.0], [1.22, -0.15, 1.75], 0.0, BLACK); if near { for k in 0..5 { let y = -0.7 + 0.125 * k as f32; s.rod([1.24, y, 0.98], [1.24, y, 1.77], 0.008, WHITE); } }
        }
        kind::LAMP => { s.cuboid([-0.18, -0.18, -0.3], [0.18, 0.18, 0.06], 0.01, CONC); s.lathe([0.0, 0.0, 0.0], [0.0, 0.0, 1.0], &[[0.0, 0.07], [5.0, 0.045], [5.02, 0.0]], GALV); s.rod([0.0, 0.0, 4.92], [0.8, 0.0, 5.05], 0.025, GALV); s.cuboid([0.55, -0.12, 5.02], [1.1, 0.12, 5.1], 0.02, GREY); s.cuboid([0.6, -0.09, 5.012], [1.06, 0.09, 5.022], 0.0, TUBE); }
        _ => {}
    }
    std::mem::take(s)
}

/// what the road's own surfaces are made of (src/gen/roadKinds.ts L), for a platform's
const PAVERS: u8 = 5; const CLEAN: u8 = 8; const OLD: u8 = 4;
/// a platform along a line: its slab in the road's materials, and what stands on it in this file's paints, both from `o` (three's axes)
#[wasm_bindgen]
pub struct Platform { p: Vec<f32>, l: Vec<u8>, c: Vec<u8>, i: Vec<u32>, s: Solid }
#[wasm_bindgen]
impl Platform {
    /// `from`..`to` m along the line, on its right (`side` 1) or left (-1); `top` over the rails, `wide`, its edge `gap` from the track's middle; `old`: the old line's (plain concrete, no band);
    /// `roof`: how much of its length is under the canopy (m); `rails`: the rails' top every 2 m along the whole line; `east`, `north`, `up`: where it is measured from
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(way: &RailWay, from: f64, to: f64, side: f64, top: f32, wide: f64, gap: f64, old: bool, roof: f64, rails: &[f32], east: f64, north: f64, up: f32) -> Platform {
        let mut o = Platform { p: vec![], l: vec![], c: vec![], i: vec![], s: Solid::new(16) }; let (from, to) = (from.max(0.0), to.min(way.length())); if to - from < 1.0 || rails.is_empty() { return o; }
        let z = |s: f64| { let f = (s / 2.0).clamp(0.0, rails.len() as f64 - 1.000001).max(0.0); let i = f as usize; let j = (i + 1).min(rails.len() - 1); rails[i] + (rails[j] - rails[i]) * (f - i as f64) as f32 };
        // a place `d` m from the track's middle on the platform's side, `h` over the rails' top; and in three's axes from `o`
        let at = |s: f64, d: f64, h: f32| { let p = way.place(s); let (sn, cs) = p[2].sin_cos(); [(p[0] + side * d * sn - east) as f32, z(s) + h - up, -(p[1] - side * d * cs - north) as f32] };
        let n = ((to - from) / 2.0).ceil() as usize; let sa = |k: usize| from + (to - from) * k as f64 / n as f64;
        // the way its blocks are laid follows the line where it is straight enough; each 2 m its own angle would tear the pattern, so the middle's
        let a = way.place((from + to) * 0.5)[2]; let mut a = a % std::f64::consts::PI; if a < 0.0 { a += std::f64::consts::PI; } let pave = [((a / std::f64::consts::PI * 255.0).round()) as u8, 0, 150]; let white = [255, 255, 255]; let yellow = [236, 178, 32];
        // its section from the track's side over the top to the back: (across, up), what the stretch to the next is made of
        let worn = [205, 196, 180]; let sec: Vec<(f64, f32, u8, [u8; 3])> = if old { vec![(gap, -0.9, CLEAN, worn), (gap, top, OLD, white), (gap + wide, top, CLEAN, worn), (gap + wide, -1.4, OLD, white)] }
            else { vec![(gap + 0.14, -0.9, CLEAN, white), (gap + 0.14, top - 0.2, CLEAN, white), (gap, top - 0.2, CLEAN, white), (gap, top, CLEAN, white), (gap + 0.5, top, CLEAN, yellow), (gap + 0.62, top, PAVERS, pave), (gap + wide - 0.3, top, CLEAN, white), (gap + wide, top, CLEAN, white), (gap + wide, -1.4, CLEAN, white)] };
        for w in sec.windows(2) { let b = (o.p.len() / 3) as u32; for k in 0..=n { for q in &w[..2] { o.p.extend(at(sa(k), q.0, q.1)); o.l.push(w[0].2); o.c.extend(w[0].3); } } for k in 0..n as u32 { let q = b + 2 * k; if side < 0.0 { o.i.extend([q, q + 2, q + 1, q + 1, q + 2, q + 3]); } else { o.i.extend([q, q + 1, q + 2, q + 1, q + 3, q + 2]); } } }
        // its ends: a slope down to the ground (1 in 8), walled each side
        for (s, d) in [(from, -1.0f64), (to, 1.0)] { let run = (top as f64 + 0.5) * 8.0; let e = s + d * run; let q = [at(s, gap + 0.14, top), at(s, gap + wide, top), at(e, gap + wide, -0.55), at(e, gap + 0.14, -0.55)]; let m = if old { OLD } else { CLEAN };
            let low = |v: [f32; 3]| [v[0], v[1] - 0.9, v[2]]; for f in [[q[0], q[1], q[2], q[3]], [low(q[0]), q[0], q[3], low(q[3])], [low(q[1]), q[1], q[2], low(q[2])]] { for flip in [false, true] { let b = (o.p.len() / 3) as u32; let wall = f[0][1] != f[1][1] || f[2][1] != f[3][1]; for v in f { o.p.extend(v); o.l.push(if wall { CLEAN } else { m }); o.c.extend(if wall && old { [205, 196, 180] } else { white }); } let up = (d > 0.0) == (side > 0.0); let _ = up; if flip { o.i.extend([b, b + 2, b + 1, b, b + 3, b + 2]); } else { o.i.extend([b, b + 1, b + 2, b, b + 2, b + 3]); } if f[0][1] == f[1][1] && f[2][1] == f[3][1] { /* (the slope itself: the face that looks up) */ let g = o.i.len(); let t: Vec<V3> = o.i[g - 6..g - 3].iter().map(|k| { let k = *k as usize * 3; [o.p[k], o.p[k + 1], o.p[k + 2]] }).collect(); if crate::solid::cross(crate::solid::sub(t[1], t[0]), crate::solid::sub(t[2], t[0]))[1] < 0.0 { o.i.truncate(g - 6); o.p.truncate(o.p.len() - 12); o.l.truncate(o.l.len() - 4); o.c.truncate(o.c.len() - 12); } } } } }
        // the canopy: columns every 7 m down its middle, a lattice beam each way, a maroon roof falling to a gutter, tubes of light under it (steel in the solid's own axes: x east, y north, z up)
        if roof > 3.0 { let bays = (roof / 7.0).round().max(1.0) as usize; let long = (bays as f64 * 7.0).min(to - from - 2.0); let s0 = (from + to - long) * 0.5; let mid = gap + wide * 0.5; let half = (wide * 0.5 + 0.9).min(3.2); let b = long / bays as f64;
            let w = |s: f64, d: f64, h: f32| -> V3 { let q = at(s, d, h); [q[0], -q[2], q[1]] }; let s = &mut o.s; let eave = top + 3.35;
            for k in 0..=bays { let x = s0 + b * k as f64; s.rod(w(x, mid, top - 0.02), w(x, mid, eave + 0.3), 0.09, WHITE); s.rod(w(x, mid, top), w(x, mid, top + 0.03), 0.2, GALV);
                for e in [-1.0f64, 1.0] { let (a, c) = (w(x, mid, eave - 0.15), w(x, mid + e * half, eave + 0.12)); let u = w(x, mid, eave + 0.42); s.rod(a, c, 0.03, WHITE); s.rod(u, w(x, mid + e * half, eave + 0.2), 0.035, WHITE); for j in 0..4 { let t = |j: usize, a: V3, c: V3| { let u = j as f32 / 4.0; [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u] }; let c2 = w(x, mid + e * half, eave + 0.2); s.rod(t(j, a, c), t(j + 1, u, c2), 0.014, WHITE); } } }
            for k in 0..bays { let (x, y) = (s0 + b * k as f64, s0 + b * (k + 1) as f64); let (x, y) = (if k == 0 { x - 0.6 } else { x }, if k + 1 == bays { y + 0.6 } else { y });
                for e in [-1.0f64, 1.0] { let q = [w(x, mid, eave + 0.5), w(y, mid, eave + 0.5), w(y, mid + e * (half + 0.25), eave + 0.24), w(x, mid + e * (half + 0.25), eave + 0.24)]; let r: Vec<V3> = q.iter().rev().copied().collect(); let up = crate::solid::cross(crate::solid::sub(q[1], q[0]), crate::solid::sub(q[2], q[0]))[2] > 0.0; let (t, u) = if up { (q.to_vec(), r) } else { (r, q.to_vec()) }; s.face(&t, MAROON); let u: Vec<V3> = u.iter().map(|p| [p[0], p[1], p[2] - 0.03]).collect(); s.face(&u, WHITE);
                    s.rod(w(x, mid + e * (half + 0.25), eave + 0.2), w(y, mid + e * (half + 0.25), eave + 0.2), 0.05, MAROON); s.rod(w(x, mid + e * half * 0.5, eave + 0.3), w(y, mid + e * half * 0.5, eave + 0.3), 0.03, WHITE); }
                let m = (x + y) * 0.5; s.rod(w(m - 0.6, mid + 0.35, eave - 0.05), w(m + 0.6, mid + 0.35, eave - 0.05), 0.035, TUBE); for g in [-0.5, 0.5] { s.rod(w(m + g, mid + 0.35, eave - 0.03), w(m + g, mid + 0.35, eave + 0.42), 0.006, GALV); } }
            // the station's name hung under it, along the track, read from both sides
            let m = (from + to) * 0.5 + b * 0.5; let (a, c) = (m - 1.2, m + 1.2); let d = mid - 0.75; for (x, y, e) in [(a, c, -0.02), (c, a, 0.02)] { let q = [w(x, d + e, eave - 0.75), w(y, d + e, eave - 0.75), w(y, d + e, eave - 0.25), w(x, d + e, eave - 0.25)]; let nn = crate::solid::cross(crate::solid::sub(q[1], q[0]), crate::solid::sub(q[2], q[0])); let out = crate::solid::sub(w(m, d + e, 0.0), w(m, d, 0.0)); if crate::solid::dot(nn, out) > 0.0 { s.picture(q, TEXT, [0, 0, 255, 255]); } else { s.picture([q[1], q[0], q[3], q[2]], TEXT, [0, 0, 255, 255]); } }
            for x in [a + 0.2, c - 0.2] { s.rod(w(x, d, eave - 0.26), w(x, d, eave + 0.45), 0.01, GALV); }
        }
        o
    }
    pub fn places(&self) -> Vec<f32> { self.p.clone() }
    pub fn layers(&self) -> Vec<u8> { self.l.clone() }
    pub fn colours(&self) -> Vec<u8> { self.c.clone() }
    pub fn indices(&self) -> Vec<u32> { self.i.clone() }
    pub fn steel(&mut self) -> crate::Model { crate::Model { s: std::mem::take(&mut self.s) } }
}

/// a trackside piece's model (`kind`), its boom so long, near (0) or far (1)
#[wasm_bindgen]
pub fn side_piece(kind: u32, size: f32, level: u32) -> crate::Model { crate::Model { s: piece(kind, size, level) } }

/// how a crossing is guarded: 0 not at all, 1 half barriers with lights, 2 barriers right across with lights, 3 the old hand barriers, 4 lights alone
/// (a number each in rows of six: kind, boom's length, east, north, heading (rad from east), and 1 where it moves or is lit with the crossing)
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
#[allow(clippy::too_many_arguments)]
pub fn crossing_gear(way: &RailWay, s: f64, wide: f64, turn: f64, guard: u32, signs: bool, stops: bool, posts: u32, away: f64, before: f64, after: f64) -> Vec<f64> {
    use kind::*; let p = way.place(s); let r = p[2] + std::f64::consts::FRAC_PI_2 + turn; let mut o = vec![]; let (cs, sn) = (turn.cos().max(0.3), turn.sin());
    for dir in [1.0f64, -1.0] {
        // coming up the road along `u`; its right hand `n` (Ghana drives on the right)
        let u = [r.cos() * dir, r.sin() * dir]; let n = [u[1], -u[0]]; let back = r + if dir > 0.0 { std::f64::consts::PI } else { 0.0 };
        // `along` m short of the track (square to it), `off` to the right of the road's middle
        // (another track beside this one on that side: past it)
        let more = if dir > 0.0 { before } else { after };
        let at = |along: f64, off: f64| { let d = (along + off * sn) / cs + more; [p[0] - u[0] * d + n[0] * off, p[1] - u[1] * d + n[1] * off] };
        let mut put = |k: u32, size: f64, q: [f64; 2], h: f64, live: f64| o.extend([k as f64, size, q[0], q[1], h, live]);
        let e = wide * 0.5 + 0.75; let left = n[1].atan2(n[0]) + std::f64::consts::PI; let half = |l: f64| (l * 2.0).round() / 2.0;
        // (across a skewed road a boom leans towards the track: set back so that its tip stays 2.6 m from it)
        let clear = |least: f64, l: f64| least.max(2.6 + l * sn.abs() * 0.95 + 0.4 * sn.abs());
        match guard {
            1 => put(BOOM, half(wide * 0.5 + 0.5), at(clear(4.7, half(wide * 0.5 + 0.5)), e), left, 1.0),
            2 => { put(BOOM, half(wide * 0.5 + 0.5), at(clear(4.7, half(wide * 0.5 + 0.5)), e), left, 1.0); put(BOOM, half(wide * 0.5 + 0.5), at(clear(4.7, half(wide * 0.5 + 0.5)), -e), left + std::f64::consts::PI, 1.0); }
            3 => put(HAND, half(wide + 1.0), at(clear(4.4, half(wide + 1.0)), e), left, 1.0),
            _ => {}
        }
        if guard == 1 || guard == 2 || guard == 4 { put(LIGHTS, 0.0, at(5.7, e + 0.35), back, 1.0); }
        if stops { put(STOP, 0.0, at(6.6, e + 0.9), back, 0.0); }
        if signs { put(WARN, 0.0, at(away, e + 0.6), back, 0.0); }
        if posts & 1 != 0 { for off in [-e, e] { for k in 0..3 { put(BOLLARD, 0.0, at(2.6 + 0.75 * k as f64, off - 0.35 * off.signum()), back, 0.0); } } }
        if posts & 2 != 0 { for off in [-e, e] { put(BLOCK, 0.0, at(6.0, off), back, 0.0); put(BLOCK, 0.0, at(7.2, off), back, 0.0); } }
    }
    o
}

/// The crossings and signals of one line as a train passes: each shuts before it and opens behind it; a signal goes red once a train is in the stretch it guards. Fixed rows, no allocation a frame
#[wasm_bindgen]
pub struct LineLife { x: Vec<[f64; 4]>, g: Vec<[f64; 5]>, o: Vec<f32>, t: Vec<[f64; 2]> }
/// how long the road is shut before a train (s: Circle's 45 to 60), how long the lamps flash alone first, and a boom's fall
const WARN_S: f64 = 40.0; const FLASH: f32 = 6.0; const FALL: f32 = 7.0;
#[wasm_bindgen]
impl LineLife {
    /// `crossings`: (along, half its width along the track, 1 worked by hand, its line's number) each; `signals`: (along, the way it faces a train from: 1 up the line, -1 down it, how far it guards, 1 a semaphore, its line's number) each; `lines` of them
    #[wasm_bindgen(constructor)]
    pub fn new(crossings: &[f64], signals: &[f64], lines: usize) -> LineLife { let x: Vec<[f64; 4]> = crossings.chunks_exact(4).map(|c| c.try_into().unwrap()).collect(); let g: Vec<[f64; 5]> = signals.chunks_exact(5).map(|c| c.try_into().unwrap()).collect(); let n = x.len() * 2 + g.len(); LineLife { x, g, o: vec![0.0; n], t: vec![[-1e9, 0.0]; lines.max(1)] } }
    /// the train on line `k`: its middle and its speed (none there: far off)
    pub fn train(&mut self, k: usize, s: f64, v: f64) { if let Some(t) = self.t.get_mut(k) { *t = [s, v]; } }
    /// a frame on, with half a train's length. Out: for each crossing how far down its booms are (0 to 1) and how long its lamps have flashed (s, 0: dark); then each signal, 1 red, 0 clear (an arm moves between)
    pub fn step(&mut self, dt: f32, half: f64) {
        for (k, c) in self.x.iter().enumerate() {
            let [s, v] = self.t[c[3] as usize]; let d = c[0] - s; let gap = d.abs() - half - c[1]; let coming = d * v > 0.0 && v.abs() > 0.2; let on = gap < 3.0 || (coming && (gap / v.abs() < WARN_S || gap < 30.0)) || (gap < 25.0 && v.abs() <= 0.2 && self.o[2 * k + 1] > 0.0);
            let l = &mut self.o[2 * k + 1]; *l = if on { *l + dt } else { 0.0 }; let down = on && (*l > FLASH || c[2] > 0.5); let b = &mut self.o[2 * k]; *b = (*b + if down { dt / FALL } else { -dt / FALL }).clamp(0.0, 1.0);
        }
        let b = 2 * self.x.len();
        for (k, g) in self.g.iter().enumerate() { let s = self.t[g[4] as usize][0]; let (lo, hi) = if g[1] > 0.0 { (g[0], g[0] + g[2]) } else { (g[0] - g[2], g[0]) }; let red = s + half > lo && s - half < hi && if g[1] > 0.0 { s + half > g[0] + 1.0 } else { s - half < g[0] - 1.0 }; let o = &mut self.o[b + k]; *o = if g[3] > 0.5 { (*o + if red { dt } else { -dt } / 1.2).clamp(0.0, 1.0) } else { red as u32 as f32 }; }
    }
    /// as another stood, whose crossing `from[k]` is this one's k (or none: -1): the document has changed, not the train
    pub fn carry(&mut self, was: &LineLife, from: &[i32]) { for (k, f) in from.iter().enumerate() { let f = *f as usize; if k < self.x.len() && f < was.x.len() { self.o[2 * k] = was.o[2 * f]; self.o[2 * k + 1] = was.o[2 * f + 1]; } } }
    pub fn out(&self) -> *const f32 { self.o.as_ptr() }
    pub fn count(&self) -> usize { self.o.len() }
}

/// The pieces standing along the lines, sorted each time the eye has moved a metre (or a crossing works) into what is drawn: each sort's near ones, its far ones, none past `reach`
#[wasm_bindgen]
pub struct SideSet { r: Vec<[f64; 8]>, first: Vec<u32>, m: Vec<f32>, n: Vec<u32>, eye: [f64; 3], moving: bool }
#[wasm_bindgen]
impl SideSet {
    /// rows of eight: its sort, east, up, north, heading (rad from east), what drives it (-1 nothing, -2 always lit, else k: crossing k, or 10000 + k: signal k), its words' cell, 0
    #[wasm_bindgen(constructor)]
    pub fn new(rows: &[f64], sorts: usize) -> SideSet { let mut r: Vec<[f64; 8]> = rows.chunks_exact(8).map(|q| q.try_into().unwrap()).collect(); r.sort_by_key(|q| q[0] as u32); let mut first = vec![0u32; sorts + 1]; for q in &r { first[q[0] as usize + 1] += 1; } for k in 0..sorts { first[k + 1] += first[k]; } let n = r.len(); SideSet { r, first, m: vec![0.0; n * 2 * 20], n: vec![0; sorts * 2], eye: [f64::MAX; 3], moving: true } }
    /// how many of sort `k` there can be
    pub fn most(&self, k: usize) -> u32 { self.first[k + 1] - self.first[k] }
    /// whether anything is to be drawn anew: twenty numbers each (its matrix; booms' fall, lamps' time, words' cell, 0), sort by sort, near then far
    pub fn step(&mut self, x: f64, y: f64, z: f64, near: f64, reach: f64, life: &LineLife) -> bool {
        let live = life.o.iter().any(|v| *v > 0.0); let still = (x - self.eye[0]).abs() + (y - self.eye[1]).abs() + (z - self.eye[2]).abs() < 1.0; if still && !live && !self.moving { return false; } self.moving = live; if !still { self.eye = [x, y, z]; }
        let (total, [ex, ey, ez], b) = (self.r.len(), self.eye, 2 * life.x.len()); self.n.fill(0);
        for q in &self.r {
            let k = q[0] as usize; let d2 = (q[1] - ex).powi(2) + (q[2] - ey).powi(2) + (q[3] + ez).powi(2); if d2 > reach * reach { continue; } let l = (d2 > near * near) as usize;
            let at = (l * total + self.first[k] as usize + self.n[2 * k + l] as usize) * 20; self.n[2 * k + l] += 1; let (s, c) = (q[4].sin() as f32, q[4].cos() as f32); let g = q[5];
            let st = if g >= 10000.0 { [life.o[b + g as usize - 10000], 0.0] } else if g >= 0.0 { [life.o[2 * g as usize], life.o[2 * g as usize + 1]] } else { [if g < -1.5 { 1.0 } else { 0.0 }, 0.0] };
            self.m[at..at + 20].copy_from_slice(&[c, 0.0, -s, 0.0, 0.0, 1.0, 0.0, 0.0, s, 0.0, c, 0.0, q[1] as f32, q[2] as f32, -q[3] as f32, 1.0, st[0], st[1], q[6] as f32, 0.0]);
        }
        true
    }
    pub fn counts(&self) -> *const u32 { self.n.as_ptr() }
    /// where sort `k`'s begin, near (0) or far (1)
    pub fn at(&self, k: usize, level: usize) -> *const f32 { self.m[(level * self.r.len() + self.first[k] as usize) * 20..].as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// every piece is whole: real numbers, corners that exist, unit normals, and lighter from far
    #[test]
    fn pieces_whole() { for k in 0..=kind::LAMP { let n: Vec<usize> = (0..2).map(|l| { let s = piece(k, 5.0, l); assert!(!s.i.is_empty() && s.i.iter().all(|i| *i < s.count()), "{k}"); assert!(s.p.iter().chain(&s.n).all(|v| v.is_finite()), "{k}"); for n in s.n.chunks_exact(3) { assert!(((n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt() - 1.0).abs() < 1e-3, "{k} {n:?}"); } s.i.len() / 3 }).collect(); println!("{k}: {n:?}"); assert!(n[1] <= n[0]); } }
    /// what is to be read or seen faces ahead, never the post it hangs on
    #[test]
    fn signs_face() { for (k, id) in [(kind::WARN, WHITE), (kind::WARN, RED), (kind::STOP, RED | 128), (kind::STOP, RED), (kind::LIGHTS, RED), (kind::SIGNAL, TEXT), (kind::KM, TEXT), (kind::SPEED, TEXT_YELLOW), (kind::WHISTLE, TEXT), (kind::NOTICE, TEXT), (kind::NAME, TEXT)] { let s = piece(k, 5.0, 0); let v: Vec<f32> = (0..s.count() as usize).filter(|i| s.a[4 * i] == id).map(|i| s.n[3 * i]).collect(); assert!(!v.is_empty() && v.iter().any(|x| *x > 0.99), "{k} {id}: {v:?}"); if k != kind::NAME && k != kind::KM { assert!(v.iter().all(|x| *x > -0.5), "{k} {id}: {v:?}"); } } }
    #[test]
    fn platform_whole() { let w = RailWay::new(&[0.0, 0.0, 0.0, 400.0, 0.0, 300.0, 700.0, 200.0, 0.0], 600.0); let z = vec![20.5; 400]; for side in [1.0, -1.0] { for old in [false, true] { let p = Platform::new(&w, 200.0, 420.0, side, 0.6, 5.0, 1.55, old, 28.0, &z, 300.0, 0.0, 20.0); assert!(p.i.iter().all(|i| (*i as usize) < p.p.len() / 3) && p.p.iter().all(|v| v.is_finite()) && p.l.len() * 3 == p.p.len());
        // (its top looks up)
        let mut up = 0.0; for t in p.i.chunks_exact(3) { let q = |k: usize| { let k = t[k] as usize * 3; [p.p[k], p.p[k + 1], p.p[k + 2]] }; let n = crate::solid::cross(crate::solid::sub(q(1), q(0)), crate::solid::sub(q(2), q(0))); if n[1].abs() > 0.999 * crate::solid::dot(n, n).sqrt() && q(0)[1] > 1.05 { assert!(n[1] > 0.0); up += n[1] * 0.5; } } assert!(up > 1000.0, "{up}"); println!("{} + {}", p.i.len() / 3, p.s.i.len() / 3); } } }
    /// shut before the train is on it, open after it has gone; a signal red behind it
    #[test]
    fn shuts_and_opens() { let mut l = LineLife::new(&[1000.0, 5.0, 0.0, 1.0], &[900.0, 1.0, 600.0, 0.0, 1.0], 2); let (mut s, mut red) = (0.0, false); while s < 2500.0 { s += 25.0 / 60.0; l.train(1, s, 25.0); l.step(1.0 / 60.0, 22.0); if (s - 1000.0f64).abs() < 27.0 { assert!(l.o[0] > 0.99, "{s}: {}", l.o[0]); } if s < 850.0 { assert_eq!(l.o[2], 0.0); } red |= l.o[2] == 1.0; } assert!(l.o[0] == 0.0 && l.o[1] == 0.0 && red && l.o[2] == 0.0); }
    /// near ones near, far ones far, none past the reach, and nothing done while nothing moves
    #[test]
    fn sorted() { let l = LineLife::new(&[0.0, 5.0, 0.0, 0.0], &[], 1); let mut s = SideSet::new(&[1.0, 10.0, 0.0, 0.0, 0.0, 0.0, 3.0, 0.0, 0.0, 100.0, 0.0, 0.0, 1.0, -2.0, 0.0, 0.0, 1.0, 2000.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 1.0, 200.0, 0.0, 5.0, 0.0, -1.0, 7.0, 0.0], 2); assert!(s.step(0.0, 0.0, 0.0, 50.0, 900.0, &l)); assert_eq!(s.n, [0, 1, 1, 1]); assert!(!s.step(0.1, 0.0, 0.0, 50.0, 900.0, &l) || s.moving); assert!(!s.step(0.2, 0.0, 0.0, 50.0, 900.0, &l)); let f = |k: usize, l: usize| unsafe { std::slice::from_raw_parts(s.at(k, l), 20) }; assert_eq!(f(1, 0)[18], 3.0); assert_eq!(f(1, 1)[12], 200.0); assert_eq!(f(1, 1)[14], -5.0); assert_eq!(f(0, 1)[16], 1.0); }
    /// the booms stand clear of the rails and reach over the road, square or skewed
    #[test]
    fn booms_clear() { let w = RailWay::new(&[0.0, 0.0, 0.0, 1000.0, 0.0, 0.0], 600.0); for turn in [0.0, 0.6, -0.6] { for g in 1..=3 { let o = crossing_gear(&w, 500.0, 7.0, turn, g, true, true, 3, 60.0, 0.0, 0.0); for q in o.chunks_exact(6) { assert!(q[3].abs() > 2.2, "{q:?}"); if q[1] > 0.0 { let tip = q[3] + q[1] * q[4].sin(); assert!(tip.abs() > 1.9 && tip * q[3] > 0.0, "turn {turn} guard {g}: tip {tip}"); } } } } }
}
