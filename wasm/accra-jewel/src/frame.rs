//! jewel.ts placeFrame: the frame at a place on a body at its rest (earFrame, limbFrame, section, rayHit; contract.ts
//! socketAt and landmarkAt), the same steps in the same order as the TypeScript, so every number is its own to the bit.
//!
//! What the TypeScript reads by name is given here by slot, once a pack (`Statics`): the contract's sockets (SOCKETS),
//! the face's landmarks (FACES), the regions' indices, the neck's base landmark; the base mesh's triangles, its ears,
//! each base vertex's region. A body (`Body`) is its rest in base order (positions, normals), once a bake.
use crate::js;
use crate::m4::{add, conj, cross, dot, flat, frame_of, len, quat_mul, quat_of, sc, sub, turn_by, unit, Quat, V3};

/// the sockets read, by slot: head, back, neck, then each side's (L then R) ring1..ring5 and wrist
pub const SOCKETS: usize = 15;
pub const S_HEAD: usize = 0;
pub const S_BACK: usize = 1;
pub const S_NECK: usize = 2;
/// a side's socket: `i` 0..4 ring1..ring5, 5 the wrist
#[inline]
pub fn s_side(right: bool, i: usize) -> usize {
    3 + if right { 6 } else { 0 } + i
}
/// the face's landmarks read, by slot: nose-wing-l, -r, subnasale, nose-tip, brow-mid-l, -r, brow-outer-l, -r,
/// lower-lip, ear-lobe-l, -r
pub const FACES: usize = 11;
const F_NOSE_WING: usize = 0;
const F_SUBNASALE: usize = 2;
const F_NOSE_TIP: usize = 3;
const F_BROW_MID: usize = 4;
const F_BROW_OUTER: usize = 6;
const F_LOWER_LIP: usize = 8;
const F_EAR_LOBE: usize = 9;
/// the regions read, by slot: neck, hand.L, hand.R, forearm.L, forearm.R
pub const REGIONS: usize = 5;

/// the navel's top rim on the base mesh, and its dip 9 mm under it (jewel.ts NAVEL, NAVEL_DIP)
const NAVEL: usize = 4116;
const NAVEL_DIP: usize = 4121;
/// the neck's radius the chains are worn at their own size on (jewel.ts NECK_RADIUS)
pub const NECK_RADIUS: f64 = 0.046;

/// a place's spot (jewel.ts Spot), as the wrapper numbers it
pub const SPOT_FINGER: u32 = 0;
pub const SPOT_WRIST: u32 = 1;
pub const SPOT_LOBE: u32 = 2;
pub const SPOT_HELIX: u32 = 3;
pub const SPOT_NOSTRIL: u32 = 4;
pub const SPOT_SEPTUM: u32 = 5;
pub const SPOT_BROW: u32 = 6;
pub const SPOT_LIP: u32 = 7;
pub const SPOT_NAVEL: u32 = 8;
// (9: the neck, every other number too)

/// why a frame was not found (the TypeScript's throw): the wrapper says it in the TypeScript's words
pub const E_SOCKET: i32 = 0x100;
pub const E_FACE: i32 = 0x200;
pub const E_EAR: i32 = 0x300;
pub const E_LANDMARK: i32 = 0x400;

/// a socket as the contract has it (SocketDef)
#[derive(Default, Clone)]
pub struct Socket {
    pub on: bool,
    pub verts: Vec<u32>,
    pub w: Vec<f64>,
    pub tri: [u32; 3],
    pub rest_quat: Quat,
}

/// what the frames are found from that is the pack's (once): jewel.ts JewelBody's labels, base, sockets, landmarks,
/// face, ears, tri
pub struct Statics {
    pub labels: Vec<u8>,
    pub base: Vec<f32>,
    pub tri: Vec<u32>,
    pub ears: Vec<u32>,
    /// the ears' vertices as a set (`new Set(b.ears)`), a bit a vertex
    in_ear: Vec<u64>,
    pub sockets: Vec<Socket>,
    /// a base vertex each, u32::MAX where the face has none
    pub face: [u32; FACES],
    /// each region's index in the contract's list (−1: none)
    pub regions: [i32; REGIONS],
    /// the neck's base (landmarks.neckBase): its triangle and barycentrics, or none
    pub neck_base: Option<([u32; 3], [f64; 3])>,
}

impl Statics {
    pub fn new(labels: &[u8], base: &[f32], tri: &[u32], ears: &[u32]) -> Statics {
        let top = ears.iter().copied().max().map_or(0, |m| m as usize + 1);
        let mut in_ear = vec![0u64; (top + 63) / 64];
        for &v in ears {
            in_ear[v as usize >> 6] |= 1u64 << (v & 63);
        }
        Statics {
            labels: labels.to_vec(),
            base: base.to_vec(),
            tri: tri.to_vec(),
            ears: ears.to_vec(),
            in_ear,
            sockets: vec![Socket::default(); SOCKETS],
            face: [u32::MAX; FACES],
            regions: [-1; REGIONS],
            neck_base: None,
        }
    }
    #[inline]
    fn ear(&self, v: u32) -> bool {
        let i = v as usize >> 6;
        i < self.in_ear.len() && self.in_ear[i] & (1u64 << (v & 63)) != 0
    }
}

/// a place's frame (jewel.ts PlaceFrame; mirror and bone are the wrapper's)
pub struct Frame {
    pub o: V3,
    pub x: V3,
    pub y: V3,
    pub z: V3,
    pub radius: Option<f64>,
    pub surface: Option<f64>,
}

#[inline(always)]
fn vtx(p: &[f32], v: usize) -> V3 {
    [js::at32(p, 3 * v), js::at32(p, 3 * v + 1), js::at32(p, 3 * v + 2)]
}

/// a socket on this body: its place, the turn from the base body to this one, and its bone's own axes there
struct At {
    o: V3,
    turn: Quat,
    bone: Quat,
}

/// the body at its rest in base order (positions, normals) and the frames found on it
pub struct Body<'a> {
    pub s: &'a Statics,
    pub pos: &'a [f32],
    pub nrm: &'a [f32],
    /// scratch: a section's points, an ear's points
    pts: Vec<V3>,
}

impl<'a> Body<'a> {
    pub fn new(s: &'a Statics, pos: &'a [f32], nrm: &'a [f32], pts: Vec<V3>) -> Body<'a> {
        Body { s, pos, nrm, pts }
    }
    pub fn into_scratch(self) -> Vec<V3> {
        self.pts
    }

    /// contract.ts socketAt, and jewel.ts socket's turn
    fn socket(&self, slot: usize) -> Result<At, i32> {
        let s = &self.s.sockets[slot];
        if !s.on {
            return Err(E_SOCKET | slot as i32);
        }
        let mut p: V3 = [0.0, 0.0, 0.0];
        for i in 0..s.verts.len() {
            let w = s.w.get(i).copied().unwrap_or(f64::NAN);
            for a in 0..3 {
                p[a] += w * js::at32(self.pos, s.verts[i] as usize * 3 + a);
            }
        }
        let (t0, t1, t2) = (s.tri[0] as usize, s.tri[1] as usize, s.tri[2] as usize);
        let f0 = frame_of(&self.s.base, t0, t1, t2);
        let f1 = frame_of(self.pos, t0, t1, t2);
        let mut r = [0.0f64; 9];
        for a in 0..3 {
            for b in 0..3 {
                r[a * 3 + b] = f1[a] * f0[b] + f1[3 + a] * f0[3 + b] + f1[6 + a] * f0[6 + b];
            }
        }
        let q = quat_mul(&quat_of(&r), &s.rest_quat);
        Ok(At { o: p, turn: quat_mul(&q, &conj(&s.rest_quat)), bone: q })
    }

    fn face_at(&self, slot: usize) -> Result<(V3, V3), i32> {
        let v = self.s.face[slot];
        if v == u32::MAX {
            return Err(E_FACE | slot as i32);
        }
        Ok((vtx(self.pos, v as usize), unit(&vtx(self.nrm, v as usize))))
    }

    /// placeFrame's `frame`: x from y and z (the left's right-handed, the right's mirrored)
    fn frame(o: V3, y: &V3, z: &V3, right: bool, surface: Option<f64>) -> Frame {
        let zz = unit(z);
        let yy = flat(y, &zz);
        let x = cross(&yy, &zz);
        Frame { o, x: if right { sc(&x, -1.0) } else { x }, y: yy, z: zz, radius: None, surface }
    }

    /// jewel.ts placeFrame (`finger`: 0 thumb .. 4 little, for a finger's place)
    pub fn place_frame(&mut self, spot: u32, right: bool, finger: usize) -> Result<Frame, i32> {
        let lr = if right { 1 } else { 0 };
        match spot {
            SPOT_FINGER | SPOT_WRIST => self.limb_frame(spot, right, finger),
            SPOT_LOBE | SPOT_HELIX => {
                let t = self.socket(S_HEAD)?.turn;
                self.ear_frame(spot, right, &t)
            }
            SPOT_NOSTRIL => {
                let t = self.socket(S_HEAD)?.turn;
                let (p, n) = self.face_at(F_NOSE_WING + lr)?;
                Ok(Self::frame(add(&p, &sc(&n, -0.0008)), &turn_by(&t, &[0.0, 1.0, 0.0]), &n, right, Some(0.0008)))
            }
            SPOT_SEPTUM => {
                let t = self.socket(S_HEAD)?.turn;
                let up = turn_by(&t, &[0.0, 1.0, 0.0]);
                let fwd = turn_by(&t, &[0.0, 0.0, 1.0]);
                let (ap, _) = self.face_at(F_SUBNASALE)?;
                let (cp, _) = self.face_at(F_NOSE_TIP)?;
                let o = add(&add(&ap, &sc(&sub(&cp, &ap), 0.3)), &sc(&up, 0.0012));
                Ok(Self::frame(o, &up, &fwd, right, None))
            }
            SPOT_BROW => {
                let t = self.socket(S_HEAD)?.turn;
                let (ap, an) = self.face_at(F_BROW_MID + lr)?;
                let (cp, cn) = self.face_at(F_BROW_OUTER + lr)?;
                let p = add(&sc(&ap, 1.0 / 3.0), &sc(&cp, 2.0 / 3.0));
                let n = unit(&add(&sc(&an, 1.0 / 3.0), &sc(&cn, 2.0 / 3.0)));
                Ok(Self::frame(add(&p, &sc(&n, -0.002)), &turn_by(&t, &[0.0, 1.0, 0.0]), &n, right, Some(0.002)))
            }
            SPOT_LIP => {
                let t = self.socket(S_HEAD)?.turn;
                let (p, n) = self.face_at(F_LOWER_LIP)?;
                let up = turn_by(&t, &[0.0, 1.0, 0.0]);
                Ok(Self::frame(add(&add(&p, &sc(&up, -0.003)), &sc(&n, -0.0025)), &up, &n, right, Some(0.0025)))
            }
            SPOT_NAVEL => {
                let back = self.socket(S_BACK)?.turn;
                let fwd = turn_by(&back, &[0.0, 0.0, 1.0]);
                let mid = sc(&add(&vtx(self.pos, NAVEL), &vtx(self.pos, NAVEL_DIP)), 0.5);
                Ok(Self::frame(add(&mid, &sc(&fwd, -0.002)), &turn_by(&back, &[0.0, 1.0, 0.0]), &fwd, right, Some(0.002)))
            }
            _ => self.neck_frame(right),
        }
    }

    /// placeFrame's neck: the middle of the neck's skin from 1 to 4 cm over the front of its base, level with that front;
    /// its radius half its least width across, a centimetre at a time from 2 to 8 cm over its base
    fn neck_frame(&mut self, right: bool) -> Result<Frame, i32> {
        let (lt, lb) = self.s.neck_base.ok_or(E_LANDMARK)?;
        let mut base: V3 = [0.0; 3];
        for a in 0..3 {
            base[a] = lb[0] * js::at32(self.pos, lt[0] as usize * 3 + a)
                + lb[1] * js::at32(self.pos, lt[1] as usize * 3 + a)
                + lb[2] * js::at32(self.pos, lt[2] as usize * 3 + a);
        }
        let t = self.socket(S_BACK)?.turn;
        let up = turn_by(&t, &[0.0, 1.0, 0.0]);
        let neck = self.s.regions[0];
        let labels = &self.s.labels;
        let (mut x0, mut x1, mut z0, mut z1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
        for v in 0..labels.len() {
            if labels[v] as i32 != neck {
                continue;
            }
            let p = vtx(self.pos, v);
            let h = dot(&sub(&p, &base), &up);
            if h < 0.01 || h > 0.04 {
                continue;
            }
            x0 = js::min(x0, p[0]);
            x1 = js::max(x1, p[0]);
            z0 = js::min(z0, p[2]);
            z1 = js::max(z1, p[2]);
        }
        let n = self.socket(S_NECK)?.o;
        let o: V3 = if x0.is_finite() { [(x0 + x1) / 2.0, base[1], (z0 + z1) / 2.0] } else { [n[0], base[1], n[2]] };
        let across = turn_by(&t, &[1.0, 0.0, 0.0]);
        let mut lo = [f64::INFINITY; 6];
        let mut hi = [f64::NEG_INFINITY; 6];
        for v in 0..labels.len() {
            if labels[v] as i32 != neck {
                continue;
            }
            let p = vtx(self.pos, v);
            let k = (dot(&sub(&p, &base), &up) / 0.01).floor() - 2.0;
            // (NaN: the TypeScript writes lo[NaN], a key none reads)
            if !(k >= 0.0 && k <= 5.0) {
                continue;
            }
            let k = k as usize;
            let a = dot(&p, &across);
            lo[k] = js::min(lo[k], a);
            hi[k] = js::max(hi[k], a);
        }
        let mut least = f64::INFINITY;
        let mut any = false;
        for k in 0..6 {
            let w = hi[k] - lo[k];
            if w > 0.03 {
                least = js::min(least, w);
                any = true;
            }
        }
        let mut f = Self::frame(o, &up, &turn_by(&t, &[0.0, 0.0, 1.0]), right, None);
        f.radius = Some(if any { least / 2.0 } else { NECK_RADIUS });
        Ok(f)
    }

    /// jewel.ts earFrame: z out of the ear's own plane (its vertices' least spread, outward), y up the head in it; o in
    /// the middle of the ear's thickness where it is pierced, and how far its outer face is
    fn ear_frame(&mut self, spot: u32, right: bool, t: &Quat) -> Result<Frame, i32> {
        let s = if right { -1.0 } else { 1.0 };
        let up = turn_by(t, &[0.0, 1.0, 0.0]);
        let out = turn_by(t, &[s, 0.0, 0.0]);
        let mid = self.socket(S_HEAD)?.o;
        let lv = self.s.face[F_EAR_LOBE + if right { 1 } else { 0 }];
        let lobe: V3 = if lv == u32::MAX { [f64::NAN; 3] } else { vtx(self.pos, lv as usize) };
        let mut ear = std::mem::take(&mut self.pts);
        ear.clear();
        for &v in &self.s.ears {
            let p = vtx(self.pos, v as usize);
            if dot(&sub(&p, &mid), &out) > 0.0 && len(&sub(&p, &lobe)) < 0.07 {
                ear.push(p);
            }
        }
        if ear.len() < 12 {
            self.pts = ear;
            return Err(E_EAR);
        }
        // (the ear's plane: the covariance's least way, by its two greatest found by powers)
        let mut sum: V3 = [0.0, 0.0, 0.0];
        for p in &ear {
            sum = add(&sum, p);
        }
        let m = sc(&sum, 1.0 / ear.len() as f64);
        let mut c = [0.0f64; 9];
        for p in &ear {
            let d = sub(p, &m);
            for i in 0..3 {
                for j in 0..3 {
                    c[3 * i + j] += d[i] * d[j];
                }
            }
        }
        let cv = |v: &V3| -> V3 {
            [
                c[0] * v[0] + c[1] * v[1] + c[2] * v[2],
                c[3] * v[0] + c[4] * v[1] + c[5] * v[2],
                c[6] * v[0] + c[7] * v[1] + c[8] * v[2],
            ]
        };
        let mut e1 = up;
        let mut e2 = turn_by(t, &[0.0, 0.0, 1.0]);
        for _ in 0..40 {
            e1 = unit(&cv(&e1));
        }
        for _ in 0..40 {
            e2 = cv(&e2);
            e2 = flat(&e2, &e1);
        }
        let mut n = unit(&cross(&e1, &e2));
        if dot(&n, &out) < 0.0 {
            n = sc(&n, -1.0);
        }
        let y = flat(&up, &n);
        let p0: V3 = if spot == SPOT_LOBE {
            add(&lobe, &sc(&y, 0.0055))
        } else {
            // (the rim's top: the highest of the ear's points whose skin faces up)
            let mut top: Option<V3> = None;
            for &v in &self.s.ears {
                let p = vtx(self.pos, v as usize);
                if dot(&sub(&p, &mid), &out) <= 0.0
                    || len(&sub(&p, &lobe)) >= 0.07
                    || dot(&unit(&vtx(self.nrm, v as usize)), &y) < 0.6
                {
                    continue;
                }
                match top {
                    Some(tp) if !(dot(&p, &y) > dot(&tp, &y)) => {}
                    _ => top = Some(p),
                }
            }
            add(&top.unwrap_or(ear[0]), &sc(&y, -0.004))
        };
        self.pts = ear;
        // (its outer face there: the outermost the line through p0 along n meets the ear's skin within 8 mm of p0; its
        // thickness from the next it meets, or else a lobe's or a rim's, 3.6 mm and 3 mm)
        let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
        for tr in self.s.tri.chunks_exact(3) {
            let (i, j, l) = (tr[0], tr[1], tr[2]);
            if !self.s.ear(i) || !self.s.ear(j) || !self.s.ear(l) {
                continue;
            }
            if let Some(tt) = ray_hit(&p0, &n, &vtx(self.pos, i as usize), &vtx(self.pos, j as usize), &vtx(self.pos, l as usize)) {
                if tt.abs() < 0.008 {
                    lo = js::min(lo, tt);
                    hi = js::max(hi, tt);
                }
            }
        }
        if !hi.is_finite() {
            hi = 0.0;
        }
        let half = if hi - lo > 0.0012 && hi - lo < 0.008 {
            (hi - lo) / 2.0
        } else if spot == SPOT_LOBE {
            0.0018
        } else {
            0.0015
        };
        Ok(Self::frame(add(&p0, &sc(&n, hi - half)), &y, &n, right, Some(half)))
    }

    /// jewel.ts limbFrame: a finger's or a wrist's frame: its socket's bone axis, the back of the hand, and the skin's
    /// middle and radius at the ring's station
    fn limb_frame(&mut self, spot: u32, right: bool, finger: usize) -> Result<Frame, i32> {
        let hand = self.s.regions[1 + if right { 1 } else { 0 }];
        let forearm = self.s.regions[3 + if right { 1 } else { 0 }];
        let ix = self.socket(s_side(right, 1))?;
        let li = self.socket(s_side(right, 4))?;
        let across = unit(&sub(&ix.o, &li.o));
        let along = unit(&turn_by(&ix.bone, &[0.0, 1.0, 0.0]));
        let mut back = unit(&if right { cross(&along, &across) } else { cross(&across, &along) });
        {
            let mid = sc(&add(&ix.o, &li.o), 0.5);
            let (mut m, mut k) = (0.0f64, 0u32);
            let labels = &self.s.labels;
            for v in 0..labels.len() {
                if labels[v] as i32 != hand {
                    continue;
                }
                let r = sub(&vtx(self.pos, v), &mid);
                if dot(&r, &along).abs() > 0.012 {
                    continue;
                }
                m += dot(&r, &back);
                k += 1;
            }
            if k != 0 && m > 0.0 {
                back = sc(&back, -1.0);
            }
        }
        let r3 = self.socket(s_side(right, 2))?.o;
        let r4 = self.socket(s_side(right, 3))?.o;
        let spacing = len(&sub(&r3, &r4));
        let fr = |o: V3, y: &V3, z: &V3, radius: f64| -> Frame {
            let zz = flat(z, y);
            let x = cross(y, &zz);
            Frame { o, x: if right { sc(&x, -1.0) } else { x }, y: *y, z: zz, radius: Some(radius), surface: None }
        };
        if spot == SPOT_WRIST {
            let w = self.socket(s_side(right, 5))?;
            let y = unit(&turn_by(&w.bone, &[0.0, 1.0, 0.0]));
            let (shift, radius) = self.section(&[hand, forearm], &w.o, &y, 0.004, 0.06);
            return Ok(fr(add(&w.o, &shift), &y, &back, radius));
        }
        let thumb = finger == 0;
        let s = self.socket(s_side(right, finger))?;
        let y = unit(&turn_by(&s.bone, &[0.0, 1.0, 0.0]));
        // (the finger's skin: the hand's vertices in a tube about its axis, as wide as about half the fingers' spacing)
        let cut = if thumb { 0.75 * spacing } else { 0.55 * spacing };
        let mut lf = 0.0f64;
        let labels = &self.s.labels;
        for v in 0..labels.len() {
            if labels[v] as i32 != hand {
                continue;
            }
            let r = sub(&vtx(self.pos, v), &s.o);
            let t = dot(&r, &y);
            if t > 0.0 && t < 0.14 && len(&sub(&r, &sc(&y, t))) < cut {
                lf = js::max(lf, t);
            }
        }
        let at = add(&s.o, &sc(&y, (if thumb { 0.3 } else { 0.27 }) * lf));
        let (shift, radius) = self.section(&[hand], &at, &y, 0.0025, cut);
        Ok(fr(add(&at, &shift), &y, &back, radius))
    }

    /// jewel.ts section: the skin of `regions` in a slab `half` thick about the plane through `o` square to `y`, within
    /// `cut` of the axis: its middle (as a move from o, square to y) and its radius about that middle
    fn section(&mut self, regions: &[i32], o: &V3, y: &V3, half: f64, cut: f64) -> (V3, f64) {
        let mut pts = std::mem::take(&mut self.pts);
        pts.clear();
        let labels = &self.s.labels;
        for v in 0..labels.len() {
            if !regions.contains(&(labels[v] as i32)) {
                continue;
            }
            let r = sub(&vtx(self.pos, v), o);
            let t = dot(&r, y);
            if t.abs() > half {
                continue;
            }
            let q = sub(&r, &sc(y, t));
            if len(&q) < cut {
                pts.push(q);
            }
        }
        if pts.len() < 4 {
            self.pts = pts;
            return ([0.0, 0.0, 0.0], cut * 0.6);
        }
        // (its own skin: the nearest point to the middle in each of 16 ways round it; the middle the box of those,
        // found again twice)
        let u = flat(if y[1].abs() < 0.9 { &[0.0, 1.0, 0.0] } else { &[1.0, 0.0, 0.0] }, y);
        let w = cross(y, &u);
        let (mut cu, mut cw) = (0.0f64, 0.0f64);
        let mut own: [(f64, f64); 16] = [(0.0, 0.0); 16];
        let mut nown = 0usize;
        for _ in 0..3 {
            let mut near: [Option<(f64, f64, f64)>; 16] = [None; 16];
            for q in &pts {
                let a = dot(q, &u) - cu;
                let c = dot(q, &w) - cw;
                let d = js::hypot2(a, c);
                let kf = js::min(15.0, (((js::atan2(c, a) + js::PI) / (2.0 * js::PI)) * 16.0).floor());
                // (NaN: the TypeScript's near[NaN], a key the filter never reads)
                if !(kf >= 0.0) {
                    continue;
                }
                let k = kf as usize;
                match near[k] {
                    Some((_, _, dk)) if !(d < dk) => {}
                    _ => near[k] = Some((a + cu, c + cw, d)),
                }
            }
            nown = 0;
            for x in near.iter().flatten() {
                own[nown] = (x.0, x.1);
                nown += 1;
            }
            if nown < 3 {
                break;
            }
            let (mut u0, mut u1, mut w0, mut w1) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
            for &(a, c) in &own[..nown] {
                u0 = js::min(u0, a);
                u1 = js::max(u1, a);
                w0 = js::min(w0, c);
                w1 = js::max(w1, c);
            }
            cu = (u0 + u1) / 2.0;
            cw = (w0 + w1) / 2.0;
        }
        self.pts = pts;
        let shift = add(&sc(&u, cu), &sc(&w, cw));
        let mut radius = f64::NEG_INFINITY;
        for &(a, c) in &own[..nown] {
            radius = js::max(radius, js::hypot2(a - cu, c - cw));
        }
        (shift, radius)
    }
}

/// jewel.ts rayHit: where the line p + t·d meets the triangle abc (its t), or none (Möller and Trumbore's)
fn ray_hit(p: &V3, d: &V3, a: &V3, b: &V3, c: &V3) -> Option<f64> {
    let e1 = sub(b, a);
    let e2 = sub(c, a);
    let h = cross(d, &e2);
    let det = dot(&e1, &h);
    if det.abs() < 1e-12 {
        return None;
    }
    let f = 1.0 / det;
    let s = sub(p, a);
    let u = f * dot(&s, &h);
    if u < 0.0 || u > 1.0 {
        return None;
    }
    let q = cross(&s, &e1);
    let v = f * dot(d, &q);
    if v < 0.0 || u + v > 1.0 {
        return None;
    }
    Some(f * dot(&e2, &q))
}
