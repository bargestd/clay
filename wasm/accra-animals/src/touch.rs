//! What the animals' feet mark the ground with, for the shore's sand (wasm/accra-touch; read by src/workers/shore.worker.ts):
//! a hoof, paw or claw as pose.rs `feet` sets it down, at the place it then stands and is drawn at; and the feet of whoever
//! leads a horse, from the footfalls of Adam's walk they play. Cost: one compare an animal a frame until the page sets a
//! window (Quality.shorePrints); then four, and a record a foot set down.
use crate::pose::{Body, Do};
use crate::riders::{beside, Go};
use crate::skel::{Kind, Model};
use crate::w;
use accra_touch::steps::{between, place, CLIPS};
use accra_touch::{kind, sole_press, Touch, Writer, CLAW, CLOVEN, FOOT, HIND, HOOF, LEFT, MID, PAW, RUN, SHOE, TRAINER};

/// what a kind's foot is, how long against its body (Model::size), and what it presses the ground with (kPa)
fn foot(k: Kind) -> (u32, f32, f32) {
    match k {
        Kind::Horse => (HOOF, 0.063, 230.0),
        Kind::Cattle => (CLOVEN, 0.046, 170.0),
        Kind::Goat => (CLOVEN, 0.057, 80.0),
        Kind::Dog => (PAW, 0.060, 40.0),
        Kind::Cat => (PAW, 0.058, 20.0),
        Kind::Hen | Kind::Cock => (CLAW, 0.125, 15.0),
        Kind::Chick | Kind::Dove => (CLAW, 0.150, 5.0),
    }
}

/// The feet set down this frame: up before `feet`, down after it.
pub fn feet(t: &mut Writer, m: &Model, b: &Body, d: &Do, were: [bool; 4], id: u32) {
    if d.fly > 0.02 || d.lie > 0.4 || !t.near(b.x, b.z) { return; }
    let (what, long, press) = foot(m.kind);
    for l in 0..if m.kind.bird() { 2 } else { 4 } {
        let f = &b.feet[l];
        if !were[l] || f.up { continue; }
        let fl = if l % 2 == 0 { LEFT } else { 0 } | if l >= 2 { HIND } else { 0 } | if d.gait > 0 { RUN } else { 0 };
        t.push(f.at[0], f.at[1], Touch { y: f.y, dir: b.yaw, kind: kind(what, long * m.size * b.size, fl, 0, id), press: press * b.size * if d.gait > 0 { 1.5 } else { 1.0 }, ..Touch::default() });
    }
}

/// The handler's feet as their clip went from `was` to `is` (their walk is the street people's first clip, whole).
pub fn handler(t: &mut Writer, m: &Model, b: &Body, d: &Do, was: Go, is: Go, id: u32) {
    let (Some((c0, a)), Some((c1, z))) = (was.turns(), is.turns()) else { return };
    let q = beside(m, b.size); let (sy, cy) = b.yaw.sin_cos();
    let at = (b.x + (q[0] * cy + q[2] * sy) as f64, b.z + (q[2] * cy - q[0] * sy) as f64);
    if c1 != 1 || !t.near(at.0, at.1) { return; }
    let (clip, a) = (&CLIPS[0], if c0 == 1 { a } else { z });
    between(clip, a * clip.len as f32, z * clip.len as f32, false, |s, _| {
        let (x, z, dir) = place(s, at.0, at.1, b.yaw, 1.0, MID);
        let fl = if s.foot == 0 { LEFT } else { 0 };
        t.push(x, z, Touch { y: b.y, dir, kind: kind(FOOT, SHOE, fl, TRAINER, id + 128), press: sole_press(d.speed, 0.0), ..Touch::default() });
    });
}

/// write what touches the ground within `r` of (x, z), world metres, at most `cap` marks a list (0: nothing)
#[no_mangle] pub extern "C" fn touch_window(x: f64, z: f64, r: f32, cap: usize) { w().touch.window(x, z, r, cap); }
/// how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
#[no_mangle] pub extern "C" fn touch_n() -> usize { w().touch.n() }
#[no_mangle] pub extern "C" fn touch_sheet() -> *const u32 { w().touch.sheet().0 }
#[no_mangle] pub extern "C" fn touch_clear() { w().touch.clear(); }
