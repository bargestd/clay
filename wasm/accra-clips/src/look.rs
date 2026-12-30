//! Which way the head goes in the motion of one who sits, for the simulation to turn it from there to whoever they look at
//! (accra-sim gaze.rs): at AT even places of a round, how the head is turned, where the eyes are over the middle of the hip
//! joints, and how near a hand comes to the head (a glass at the lips, a chin in a hand: that head stays as it is). In the
//! rig's own size. Made from the clips once, at load.
use crate::{math::*, store::*};

/// places of a round, and numbers at each: the head's turn (four), the eyes (three), the nearer hand's wrist from the head (m)
pub const AT: usize = 16;
pub const N: usize = 8;
/// a clip's numbers in `all`: its place in the list, then its places
pub const CLIP: usize = 1 + AT * N;
const HEAD: usize = 4;
/// the head's middle and the eyes, from its joint
const MIDDLE: V = [0.0, 0.1, 0.02];
const EYES: V = [0.0, 0.09, 0.09];

pub fn of(st: &Store, c: &Clip) -> [[f32; N]; AT] {
    let rig = &st.heads[0];
    let (mut l, mut rot, mut pos) = (Local::default(), [[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
    core::array::from_fn(|k| {
        st.pose(c, k as f32 / AT as f32, &mut l);
        fk(&l, rig, rig, &mut rot, &mut pos);
        let q = rot[HEAD];
        let hips = mul(add(pos[11], pos[14]), 0.5);
        let (at, eyes) = (add(pos[HEAD], qv(q, MIDDLE)), sub(add(pos[HEAD], qv(q, EYES)), hips));
        let hand = len(sub(pos[7], at)).min(len(sub(pos[10], at)));
        [q[0], q[1], q[2], q[3], eyes[0], eyes[1], eyes[2], hand]
    })
}

/// How far the elbows and wrists of one who sits go in a whole round, from the middle of the hip joints: to the side, and behind (m, the rig)
pub fn spread(st: &Store, c: &Clip) -> [f32; 2] {
    let rig = &st.heads[0];
    let (mut l, mut rot, mut pos) = (Local::default(), [[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
    (0..AT).fold([0.0f32; 2], |m, k| {
        st.pose(c, k as f32 / AT as f32, &mut l);
        fk(&l, rig, rig, &mut rot, &mut pos);
        let hips = mul(add(pos[11], pos[14]), 0.5);
        [6, 7, 9, 10].iter().fold(m, |m, &b| { let d = sub(pos[b], hips); [m[0].max(d[0].abs()), m[1].max(-d[2])] })
    })
}

/// `spread` is more than a seat in a row has (a train's: 0.47 m wide, the next row's back behind it)
pub fn wide(st: &Store, c: &Clip) -> bool {
    c.flags & F_SEATED != 0 && { let s = spread(st, c); s[0] > 0.31 || s[1] > 0.16 }
}

/// every seated clip of `sets`
pub fn all(st: &Store, sets: u32) -> Vec<f32> {
    let mut v = Vec::new();
    for (k, c) in st.clips.iter().enumerate().filter(|(_, c)| c.flags & F_SEATED != 0 && sets >> c.set & 1 != 0) {
        v.push(k as f32);
        v.extend(of(st, c).iter().flatten());
    }
    v
}
