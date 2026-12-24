//! The aerials' models, made once a page at three levels (near, middle, far), in the props kit's vertex layout
//! (src/render/kit/build.ts: position, normal, colour as linear bytes, aKUv in the layer's tiles, aKit = layer, paint,
//! metal, glow) and two of their own:
//!
//!   aRod  the rod's direction (model frame) and radius: the thin members (poles, arms, a Yagi's elements, the coax)
//!         are strips the vertex shader turns to the camera, a pixel wide at least, shaded as round
//!   aAer  x lift (moves up by the instance's lift), y head (turned about Y by the instance's turn), z flags (below),
//!         w a strip's side (0 none, 1 left, 2 right)
//!
//! Frame: metres, Y up, the head's front (its beam) towards -Z before it turns, the pivot axis at x = z = 0 and the foot
//! at y = 0. A wall mount's arms reach +Z to the wall at WALL (plus the instance's reach). Every model stands on one of
//! the mounts by the instance's bits: the arms and the wall plate on a wall (flag WALL_ONLY), the base plate on a slab
//! or a roof (PLATE_ONLY); the other set collapses to the origin.
//!
//! Only the UHF Yagi is made here (Kobina, 15 Dec 2026, of the coded dishes: "they look like crap"; the dishes are his
//! three models now, tools/aerials/dishes.py): a 1.3 m boom, a three-rod reflector, a folded dipole and eleven directors,
//! on a 32 mm mast.

pub const F_TILT: u8 = 1;
pub const F_REACH: u8 = 2;
pub const F_WALL_ONLY: u8 = 4;
pub const F_PLATE_ONLY: u8 = 8;
pub const F_ELEMENT: u8 = 16;
pub const F_PAINT: u8 = 32;
pub const F_POLE: u8 = 64;

/// the wall behind a wall mount (model z, m), the instance's reach added
pub const WALL: f32 = 0.26;
/// the Yagi's boom height over the mast's foot (before the lift): its elements droop about it
pub const YAGI_BOOM: f32 = 1.0;

/// props kit layers (src/render/kit/build.ts L) and their tiles (m)
const L_STEEL_RUSTY: u8 = 1;
const L_PLASTIC: u8 = 7;
const L_RUBBER: u8 = 9;
const L_STEEL: u8 = 11;
const TILE: [f32; 13] = [1.5, 1.5, 1.2, 1.2, 1.5, 2.0, 1.5, 1.0, 0.6, 0.5, 2.0, 1.0, 1.2];

#[derive(Clone, Copy)]
pub struct Surf {
    layer: u8,
    paint: f32,
    metal: f32,
    col: [u8; 3],
}

const fn s(layer: u8, paint: f32, metal: f32, col: [u8; 3]) -> Surf {
    Surf { layer, paint, metal, col }
}

/// colours as three keeps them (linear), in bytes
const PLAIN: [u8; 3] = [255, 255, 255];
const DARK: [u8; 3] = [24, 25, 27];

// (the dish's pressed steel, smooth and painted all over: the plastic scan takes the paint everywhere and has no
// corrugations or chipping in it, which the painted sheet's has; 15 Dec 2026, look1)
// (pipes, booms and elements: the bare steel scan, not the galvanised layer, which is corrugated roofing sheet)
const GALV: Surf = s(L_STEEL, 0.0, 0.85, PLAIN);
const STEEL: Surf = s(L_STEEL_RUSTY, 0.6, 0.4, [120, 120, 116]);
const LNB_DARK: Surf = s(L_PLASTIC, 0.0, 0.0, [60, 62, 66]);
const COAX: Surf = s(L_RUBBER, 0.0, 0.0, DARK);
const ALU: Surf = s(L_STEEL, 0.0, 0.7, [230, 232, 236]);

type V3 = [f32; 3];
fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn mul(a: V3, k: f32) -> V3 { [a[0] * k, a[1] * k, a[2] * k] }
fn dot(a: V3, b: V3) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn norm(a: V3) -> V3 { let l = dot(a, a).sqrt().max(1e-9); mul(a, 1.0 / l) }
/// a unit vector square to `d`
fn perp(d: V3) -> V3 { if d[1].abs() < 0.9 { norm(cross(d, [0.0, 1.0, 0.0])) } else { norm(cross(d, [1.0, 0.0, 0.0])) } }

/// what a part of a model is: lift, head, flags
#[derive(Clone, Copy)]
pub struct Tag { lift: u8, head: u8, flags: u8 }
const fn tag(lift: u8, head: u8, flags: u8) -> Tag { Tag { lift, head, flags } }

/// a model being made, then its arrays
#[derive(Default)]
pub struct Mesh {
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub kuv: Vec<f32>,
    pub rod: Vec<f32>,
    pub kit: Vec<u8>,
    pub col: Vec<u8>,
    pub aer: Vec<u8>,
    pub idx: Vec<u32>,
}

impl Mesh {
    fn vert(&mut self, p: V3, n: V3, uv: [f32; 2], rod: [f32; 4], s: Surf, t: Tag, side: u8) -> u32 {
        let i = (self.pos.len() / 3) as u32;
        self.pos.extend_from_slice(&p);
        self.nrm.extend_from_slice(&n);
        let tile = TILE.get(s.layer as usize).copied().unwrap_or(1.0);
        self.kuv.extend_from_slice(&[uv[0] / tile, uv[1] / tile]);
        self.rod.extend_from_slice(&rod);
        self.kit.extend_from_slice(&[s.layer, (s.paint * 255.0).round() as u8, (s.metal * 255.0).round() as u8, 0]);
        self.col.extend_from_slice(&s.col);
        self.aer.extend_from_slice(&[t.lift, t.head, t.flags, side]);
        i
    }

    /// a rod from a to b: a strip of two triangles the vertex shader widens to the camera. `ta`, `tb`: the ends' tags
    /// (a pole's top lifts, its foot does not)
    pub fn rod(&mut self, a: V3, b: V3, r: f32, s: Surf, ta: Tag, tb: Tag) {
        let d = sub(b, a);
        let len = dot(d, d).sqrt();
        if len < 1e-5 { return; }
        let dn = mul(d, 1.0 / len);
        let n = perp(dn);
        let rr = [dn[0], dn[1], dn[2], r];
        let w = 3.14159 * r;
        let i0 = self.vert(a, n, [-w, 0.0], rr, s, ta, 1);
        let i1 = self.vert(a, n, [w, 0.0], rr, s, ta, 2);
        let i2 = self.vert(b, n, [-w, len], rr, s, tb, 1);
        let i3 = self.vert(b, n, [w, len], rr, s, tb, 2);
        // (facing the camera once the shader has spread the sides: i0 a-, i1 a+, i2 b-, i3 b+)
        self.idx.extend_from_slice(&[i0, i1, i2, i1, i3, i2]);
    }

    /// a polyline of rods (a cable)
    fn cable(&mut self, pts: &[V3], r: f32, s: Surf, t: &[Tag]) {
        for k in 1..pts.len() { self.rod(pts[k - 1], pts[k], r, s, t[k - 1], t[k]); }
    }

    /// a box: its middle, three unit axes and half sizes
    fn bx(&mut self, c: V3, ax: [V3; 3], h: V3, s: Surf, t: Tag) {
        for f in 0..6 {
            let (k, sg) = (f / 2, if f % 2 == 0 { 1.0 } else { -1.0 });
            let n = mul(ax[k], sg);
            let (u, v) = (ax[(k + 1) % 3], ax[(k + 2) % 3]);
            let (hu, hv) = (h[(k + 1) % 3], h[(k + 2) % 3]);
            let o = add(c, mul(n, h[k]));
            let q = [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)];
            let mut ids = [0u32; 4];
            for (j, (a, b)) in q.iter().enumerate() {
                let p = add(o, add(mul(u, a * hu), mul(v, b * hv)));
                ids[j] = self.vert(p, n, [dot(p, u), dot(p, v)], [0.0; 4], s, t, 0);
            }
            // (counter-clockwise seen from outside: u x v = n for k's +side)
            if sg > 0.0 { self.idx.extend_from_slice(&[ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]]); }
            else { self.idx.extend_from_slice(&[ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]]); }
        }
    }
}

/// the mounts every model shares: the base plate (slab or roof) and the wall arms with their plate, the brace and the
/// coax down the wall; `pole_r` the pipe's radius, `top` the pipe's top before the lift, `coax_from` where the cable
/// leaves the head (already tagged)
fn mounts(m: &mut Mesh, level: u32, pole_r: f32, top: f32, pole: Surf) {
    let foot = tag(0, 0, F_POLE);
    let topt = tag(1, 0, F_POLE);
    // the pipe
    m.rod([0.0, -0.02, 0.0], [0.0, top, 0.0], pole_r, pole, foot, topt);
    // the base plate and its bolts (on a slab, or hidden in the roof's sheet)
    let plate = tag(0, 0, F_PLATE_ONLY | F_POLE);
    if level < 2 { m.bx([0.0, 0.006, 0.0], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [pole_r * 5.0, 0.006, pole_r * 5.0], pole, plate); }
    if level == 0 {
        for (x, z) in [(1.0f32, 1.0f32), (-1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)] {
            m.bx([x * pole_r * 3.8, 0.016, z * pole_r * 3.8], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [0.008, 0.008, 0.008], GALV, plate);
        }
    }
    // the wall arms: square angle at the foot and a brace up the pipe, a plate on the wall; the arms' wall ends reach
    let arm = tag(0, 0, F_WALL_ONLY | F_POLE);
    let arm_w = tag(0, 0, F_WALL_ONLY | F_REACH | F_POLE);
    let ar = 0.016;
    m.rod([0.0, 0.05, 0.0], [0.0, 0.05, WALL], ar, pole, arm, arm_w);
    m.rod([0.0, 0.32 * top.min(1.0), 0.0], [0.0, -0.12, WALL], ar * 0.8, pole, arm, arm_w);
    if level < 2 {
        m.bx([0.0, -0.02, WALL - 0.005], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [0.06, 0.13, 0.005], pole, arm_w);
        // a clamp round the pipe at the arm
        m.bx([0.0, 0.05, 0.0], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [pole_r * 1.5, 0.03, pole_r * 1.5], pole, arm);
    }
}

/// the coax: from the head down the pipe to the arm, then along it to the wall and down the wall in a loose loop
/// (on a slab or a roof, down the pipe into it)
fn coax_down(m: &mut Mesh, level: u32, from: V3, from_tag: Tag, pole_r: f32, top: f32) {
    let off = pole_r + 0.006;
    let lift = tag(1, 0, 0);
    let still = tag(0, 0, 0);
    m.cable(&[from, [off, top - 0.03, off * 0.3]], 0.0035, COAX, &[from_tag, lift]);
    m.rod([off, top - 0.03, off * 0.3], [off, 0.08, off * 0.3], 0.0035, COAX, lift, still);
    // (far off the cable's run along the arm, down the wall and into the slab is under a pixel)
    if level == 2 { return; }
    let w = tag(0, 0, F_WALL_ONLY);
    let wr = tag(0, 0, F_WALL_ONLY | F_REACH);
    let z = WALL - 0.008;
    m.cable(&[[off, 0.08, off * 0.3], [off * 0.6, 0.07, WALL * 0.5], [0.02, 0.06, z], [0.06, -0.35, z], [0.09, -0.8, z], [0.07, -1.25, z]],
        0.0035, COAX, &[w, w, wr, wr, wr, wr]);
    let p = tag(0, 0, F_PLATE_ONLY);
    m.rod([off, 0.08, off * 0.3], [off * 1.2, 0.0, off * 0.5], 0.0035, COAX, p, p);
}

/// the UHF Yagi (model 2) on its 32 mm mast: the boom across the mast at YAGI_BOOM, along -Z (its front)
pub fn yagi(level: u32) -> Mesh {
    let mut m = Mesh::default();
    let pole_r = 0.016;
    let top = YAGI_BOOM + 0.08;
    mounts(&mut m, level, pole_r, top, GALV);
    let head = tag(1, 1, 0);
    let el = tag(1, 1, F_ELEMENT);
    let yb = YAGI_BOOM;
    // the boom (square aluminium) and its clamp on the mast
    m.rod([0.0, yb, 0.34], [0.0, yb, -0.95], 0.008, ALU, head, head);
    if level < 2 {
        m.bx([0.0, yb, 0.0], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [0.025, 0.03, 0.03], STEEL, head);
    }
    // an element: two halves out from the boom (they droop apart on a bent one)
    let element = |m: &mut Mesh, y: f32, z: f32, half: f32| {
        m.rod([0.0, y, z], [half, y, z], 0.003, ALU, el, el);
        m.rod([0.0, y, z], [-half, y, z], 0.003, ALU, el, el);
    };
    // the reflector: three rods on a short upright
    let refl: &[f32] = if level == 2 { &[0.0] } else { &[-0.1, 0.0, 0.1] };
    for &dy in refl { element(&mut m, yb + dy, 0.33, 0.26); }
    if level < 2 { m.rod([0.0, yb - 0.11, 0.33], [0.0, yb + 0.11, 0.33], 0.005, ALU, head, head); }
    // the folded dipole and its box
    element(&mut m, yb, 0.18, 0.14);
    if level < 2 {
        element(&mut m, yb + 0.022, 0.18, 0.14);
        m.bx([0.0, yb - 0.03, 0.18], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], [0.035, 0.025, 0.02], LNB_DARK, head);
    }
    // the directors, shorter towards the front
    for kk in 0..11 {
        if level == 2 && kk % 5 != 0 { continue; }
        let z = 0.06 - kk as f32 * 0.098;
        element(&mut m, yb, z, 0.115 - kk as f32 * 0.003);
    }
    coax_down(&mut m, level, [0.02, yb - 0.04, 0.18], head, pole_r, top);
    m
}

/// the coded model of `kind` (only the Yagi, 2: the dishes are Kobina's models, tools/aerials/dishes.py)
pub fn model(_kind: u32, level: u32) -> Mesh { yagi(level) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn models_are_whole() {
        for kind in [2] {
            for level in 0..3 {
                let m = model(kind, level);
                let n = (m.pos.len() / 3) as u32;
                assert!(n > 0);
                assert_eq!(m.nrm.len(), m.pos.len());
                assert_eq!(m.kuv.len() / 2, n as usize);
                assert_eq!(m.rod.len() / 4, n as usize);
                assert_eq!(m.aer.len() / 4, n as usize);
                assert!(m.idx.iter().all(|&i| i < n));
                assert!(m.pos.iter().all(|x| x.is_finite()));
                eprintln!("model {kind} level {level}: {} vertices, {} triangles", n, m.idx.len() / 3);
            }
        }
    }
}
