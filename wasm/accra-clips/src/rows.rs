//! The rows the people shader reads (src/npc/materials.ts boneRow), made from the store: a row is a pose, the rig's 18
//! skinning matrices (three RGBA half texels a bone, 3 x 4 by rows), then for each other body where each bone is (one
//! texel a bone: it turns as the rig's does). A clip has as few rows as the packer found the straight line between two
//! of them needs, so its record says how many rows it has beside how long it is.
use crate::math::*;
use crate::store::*;

/// the head is drawn a little large on the street's skeletons (tools/npc/pack_models.py: the rig's head bone's scale)
pub const HEAD_SCALE: f32 = 1.06;

/// the set of those who sit (tools/npc/clips.py)
pub const SEATS: u16 = 1;

/// The phone's middle from the right hand's joint at rest, along the fingers (tools/npc/pack_models.py phone_in_palm), and the
/// turn that lays what is in the right palm in the left the same way up: the mirror in the body's middle, then the phone's own
/// (its width: a phone is the same to its left and its right), which together are a turn
const IN_PALM: V = [-0.0069, -0.104, 0.0129];
const WIDE: V = [0.1391, 0.1138, 0.9837];
const OVER: M = {
    let (w, mut m) = (WIDE, [[0.0f32; 3]; 3]);
    let mut i = 0;
    while i < 3 {
        let mut j = 0;
        while j < 3 {
            let same = if i == j { 1.0 } else { 0.0 };
            m[i][j] = (if i == 0 { -1.0 } else { 1.0 }) * (same - 2.0 * w[i] * w[j]);
            j += 1;
        }
        i += 1;
    }
    m
};

/// texels a row
pub fn width(bodies: usize) -> usize {
    NB * 3 + NB * (bodies - 1)
}

pub struct Layout {
    /// the clips' rows, and after them the legs' of those who sit (seat.rs `row`)
    pub rows: u32,
    pub legs: u32,
    /// for each clip: its first row, its length (frames at 30 a second), the metres a loop carries the body, its rows;
    /// noughts for one that is left out
    pub table: Vec<[f32; 4]>,
}

/// which rows a clip gets: none where `sets` (a bit a set) leaves it out
pub fn layout(st: &Store, sets: u32, low: bool) -> Layout {
    let mut at = 0u32;
    let table = st
        .clips
        .iter()
        .map(|c| {
            if sets >> c.set & 1 == 0 {
                return [0.0; 4];
            }
            let n = if low { c.low } else { c.rows };
            let r = [at as f32, c.len as f32, c.stride, n as f32];
            at += n;
            r
        })
        .collect();
    let legs = if sets >> SEATS & 1 == 0 { 0 } else { crate::seat::rows(&st.poses) as u32 };
    Layout { rows: at, legs, table }
}

/// the bodies' translations for a pose whose turns in the model's space are `m`: where each bone's skin goes
#[inline]
fn places(hips: V, rig: &[V; NB], h: &[V; NB], m: &[M; NB], pos: &mut [V; NB]) {
    let k = h[HIPS][1] / rig[HIPS][1];
    pos[HIPS] = add(h[HIPS], mul(sub(hips, rig[HIPS]), k));
    for b in 1..NB {
        let p = PARENT[b] as usize;
        pos[b] = add(pos[p], mv(&m[p], sub(h[b], h[p])));
    }
}

/// A standing clip's feet held in one body: each ankle at its mean place over the clip, at this body's ankle height
/// (tools/npc/pack_models.py hold_feet, which this replaces). What the two feet share is taken out by moving the whole
/// body; what is left by the knee and the ankle, half each.
fn hold(t: &mut [[V; NB]], ankles: &[[V; 2]], h: &[V; NB]) {
    let n = ankles.len() as f32;
    let mut goal = [[0.0f32; 3]; 2];
    for a in ankles {
        for k in 0..2 {
            goal[k] = add(goal[k], mul(a[k], 1.0 / n));
        }
    }
    goal[0][1] = h[FOOT_L][1];
    goal[1][1] = h[FOOT_R][1];
    for (t, a) in t.iter_mut().zip(ankles) {
        let off = [sub(a[0], goal[0]), sub(a[1], goal[1])];
        let both = mul(add(off[0], off[1]), 0.5);
        for v in t.iter_mut() {
            *v = sub(*v, both);
        }
        for (k, (shin, foot)) in [(12, FOOT_L), (15, FOOT_R)].into_iter().enumerate() {
            let own = sub(off[k], both);
            t[shin] = sub(t[shin], mul(own, 0.5));
            t[foot] = sub(t[foot], own);
        }
    }
}

/// The hands of one who sits at a table, in a body with a longer or a shorter trunk than the rig's: raised or lowered to where
/// the rig's are (`rig`: its wrists' heights over the hip joints), as far as they lie on the table; one that is up at the mouth
/// stays with the body's own mouth. The turns are every body's, so the way is shared out along the back, the shoulder, the elbow
/// and the wrist: a centimetre each in a grown body.
fn lay_hands(p: &[V; NB], t: &mut [V; NB], rig: [f32; 2], top: f32, mid: f32) {
    let by: [f32; 2] = core::array::from_fn(|s| {
        let up = ((rig[s] - top - 0.05) / 0.12).clamp(0.0, 1.0);
        (rig[s] - (p[7 + 3 * s][1] - mid)) * (1.0 - up * up * (3.0 - 2.0 * up))
    });
    let back = (by[0] + by[1]) * 0.5 * 0.3;
    t[1][1] += back * 0.5;
    for b in 2..5 {
        t[b][1] += back;
    }
    for s in 0..2 {
        for (j, share) in [0.25, 0.65, 1.0].into_iter().enumerate() {
            t[5 + 3 * s + j][1] += back + (by[s] - back) * share;
        }
    }
    t[PROP][1] += by[1];
}

/// The left hand of one who sits with it on the thigh, in another body than the rig's: brought to where the rig's lies beside
/// its hip joint and over it (`rig`), shared out along the arm as at a table.
fn lay_on_thigh(p: &[V; NB], t: &mut [V; NB], rig: V, hip: V) {
    let by = sub(rig, sub(p[7], hip));
    for (j, share) in [0.25, 0.65, 1.0].into_iter().enumerate() {
        for a in 0..2 {
            t[5 + j][a] += by[a] * share;
        }
    }
}

/// Every wanted clip's rows into `out`, `band` rows high in columns `width` texels wide side by side (4 halves a texel;
/// `out` holds bands x width x band texels, bands = its rows and the legs' over band, rounded up).
pub fn write(st: &Store, lay: &Layout, band: usize, out: &mut [u16]) {
    let bodies = st.heads.len();
    let (w, bands) = (width(bodies), ((lay.rows + lay.legs) as usize).div_ceil(band).max(1));
    let rig = &st.heads[0];
    let mut l = Local::default();
    let (mut ms, mut ts, mut ankles): (Vec<[M; NB]>, Vec<[V; NB]>, Vec<[V; 2]>) = (Vec::new(), Vec::new(), Vec::new());
    let mut wrists: Vec<[f32; 2]> = Vec::new();
    for (c, k) in st.clips.iter().zip(&lay.table) {
        let n = k[3] as usize;
        if n == 0 {
            continue;
        }
        let at = |r: usize| place_of(k[0] as usize + r, w, bands, band);
        // the turns, once for every body
        ms.clear();
        let mut hips = Vec::with_capacity(n);
        for r in 0..n {
            st.row(c, r as u32, n as u32, &mut l);
            let mut q = [[0.0f32; 4]; NB];
            let mut m = [[[0.0f32; 3]; 3]; NB];
            for b in 0..NB {
                q[b] = if b == 0 { l.rot[0] } else { qmul(q[PARENT[b] as usize], l.rot[b]) };
                m[b] = mat(q[b]);
            }
            ms.push(m);
            hips.push(l.hips);
        }
        let prop = c.flags & F_PROP != 0;
        // (in the left hand: what lies in the right palm at rest turned over into the left)
        let left = c.flags & (F_LEFT | F_SEATED) == F_LEFT;
        if left {
            ms.iter_mut().for_each(|m| m[PROP] = mm(&m[HAND_L], &OVER));
        }
        let table = (c.flags & F_SEATED != 0 && c.flags >> ON & 3 == AT_TABLE).then(|| crate::seat::TABLE[(c.flags & F_LOW != 0) as usize]);
        wrists.clear();
        let rests = c.flags & F_SEATED != 0 && c.legs & RESTS != 0;
        let mut on: Vec<V> = Vec::with_capacity(if rests { n } else { 0 });
        for (s, h) in st.heads.iter().enumerate() {
            ts.clear();
            ankles.clear();
            for (r, (m, hip)) in ms.iter().zip(&hips).enumerate() {
                let mut p = [[0.0f32; 3]; NB];
                places(*hip, rig, h, m, &mut p);
                if c.flags & F_SEATED != 0 {
                    // (its hip joints where they are at rest, in this body as in the rig)
                    let by = sub(mul(add(p[11], p[14]), 0.5), crate::seat::middle(h));
                    p.iter_mut().for_each(|v| *v = sub(*v, by));
                }
                ankles.push([p[FOOT_L], p[FOOT_R]]);
                let mut t = [[0.0f32; 3]; NB];
                for b in 0..NB {
                    let g = if b == HEAD { HEAD_SCALE } else if b == PROP && !prop { 0.0 } else { 1.0 };
                    t[b] = sub(p[b], mul(mv(&m[b], h[b]), g));
                }
                if left && prop {
                    let c = add(h[HAND_R], IN_PALM);
                    let to = add(h[HAND_L], [-IN_PALM[0], IN_PALM[1], IN_PALM[2]]);
                    t[PROP] = add(p[HAND_L], mv(&m[HAND_L], sub(sub(to, mv(&OVER, c)), h[HAND_L])));
                }
                if let Some(top) = table {
                    let mid = crate::seat::middle(h)[1];
                    if s == 0 {
                        wrists.push([p[7][1] - mid, p[10][1] - mid]);
                    } else {
                        lay_hands(&p, &mut t, wrists[r], top, mid);
                    }
                }
                if rests {
                    if s == 0 {
                        on.push(sub(p[7], h[11]));
                    } else {
                        lay_on_thigh(&p, &mut t, on[r], h[11]);
                    }
                }
                ts.push(t);
            }
            if s > 0 && c.flags & (F_PLANTED | F_SEATED) == F_PLANTED {
                hold(&mut ts, &ankles, h);
            }
            for (r, (m, t)) in ms.iter().zip(&ts).enumerate() {
                let o = at(r);
                if s == 0 {
                    for b in 0..NB {
                        let g = if b == HEAD { HEAD_SCALE } else if b == PROP && !prop { 0.0 } else { 1.0 };
                        for i in 0..3 {
                            let x = o + (b * 3 + i) * 4;
                            for j in 0..3 {
                                out[x + j] = half(m[b][i][j] * g);
                            }
                            out[x + 3] = half(t[b][i]);
                        }
                    }
                } else {
                    let o = o + (NB * 3 + (s - 1) * NB) * 4;
                    for b in 0..NB {
                        for i in 0..3 {
                            out[o + b * 4 + i] = half(t[b][i]);
                        }
                    }
                }
            }
        }
    }
}

#[inline]
fn place_of(row: usize, w: usize, bands: usize, band: usize) -> usize {
    ((row % band) * w * bands + row / band * w) * 4
}

/// The legs of those who sit, after the clips' rows in the same texture: a row a pose at a height of seat (seat.rs `row`, less
/// one), in it for each body its six bones' matrices whole (three texels a bone, thigh, shin and foot, the left's first), so
/// that a leg is one read of three texels and nothing to blend
pub fn write_legs(st: &Store, lay: &Layout, band: usize, out: &mut [u16]) {
    if lay.legs == 0 {
        return;
    }
    let (w, bands) = (width(st.heads.len()), ((lay.rows + lay.legs) as usize).div_ceil(band).max(1));
    assert!(st.heads.len() * 18 <= w);
    let mut row = lay.rows as usize;
    for p in &st.poses {
        for step in 0..p.rows() {
            let o = place_of(row, w, bands, band);
            for (s, h) in st.heads.iter().enumerate() {
                for (i, (at, q)) in crate::seat::legs(p, step, &st.heads[0], h).iter().enumerate() {
                    let m = mat(*q);
                    let t = sub(*at, mv(&m, h[11 + i]));
                    for r in 0..3 {
                        let x = o + (s * 18 + i * 3 + r) * 4;
                        for j in 0..3 {
                            out[x + j] = half(m[r][j]);
                        }
                        out[x + 3] = half(t[r]);
                    }
                }
            }
            row += 1;
        }
    }
}
