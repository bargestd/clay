//! The module's exports (feature `module`; src/workers/clips.worker.ts): the file in, the shader's rows out, once at load.
use crate::{look, math::*, rows, seat, store};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Clips {
    st: store::Store,
    lay: rows::Layout,
    band: usize,
    sets: u32,
    out: Vec<u16>,
}

#[wasm_bindgen]
impl Clips {
    /// `file`: clips.bin; `sets`: the sets wanted, a bit each; `low`: the coarser rows (Low); `band`: the texture's rows a
    /// column of them
    #[wasm_bindgen(constructor)]
    pub fn new(file: &[u8], sets: u32, low: bool, band: usize) -> Result<Clips, String> {
        let st = store::Store::read(file)?;
        let lay = rows::layout(&st, sets, low);
        let (w, all) = (rows::width(st.heads.len()), (lay.rows + lay.legs) as usize);
        let band = band.min(all).max(1);
        let mut out = vec![0u16; w * all.div_ceil(band).max(1) * band * 4];
        rows::write(&st, &lay, band, &mut out);
        rows::write_legs(&st, &lay, band, &mut out);
        Ok(Clips { st, lay, band, sets, out })
    }
    /// the clips' rows (the legs' of those who sit come after them: `legs`)
    pub fn rows(&self) -> u32 {
        self.lay.rows
    }
    pub fn legs(&self) -> u32 {
        self.lay.legs
    }
    pub fn bodies(&self) -> u32 {
        self.st.heads.len() as u32
    }
    /// texels a row, one band's
    pub fn width(&self) -> u32 {
        rows::width(self.st.heads.len()) as u32
    }
    pub fn band(&self) -> u32 {
        self.band as u32
    }
    /// six numbers a clip: its first row, its frames at 30 a second, the metres a loop carries the body, its rows, its flags
    /// (store.rs F_*), the legs that go with it (a bit a pose; store.rs WIDE)
    pub fn table(&self) -> Vec<f64> {
        self.lay.table.iter().zip(&self.st.clips).flat_map(|(k, c)| [k[0] as f64, k[1] as f64, k[2] as f64, k[3] as f64, c.flags as f64, (c.legs | if look::wide(&self.st, c) { store::WIDE } else { 0 }) as f64]).collect()
    }
    /// for the simulation: how many poses the legs have, each one's: on the ground, the knees together, the hip joints' height
    /// it was taken at, a leg over the other; then each body's hip joints' height at rest
    pub fn seats(&self) -> Vec<f32> {
        let mut v = vec![self.st.poses.len() as f32];
        v.extend(self.st.poses.iter().flat_map(|p| [p.ground as u32 as f32, p.narrow as u32 as f32, p.from, (!p.ground && p.feet[0].down != p.feet[1].down) as u32 as f32]));
        v.extend(self.st.heads.iter().map(|h| seat::middle(h)[1]));
        v
    }
    /// for the simulation: which way the head goes in each motion of those who sit (look.rs)
    pub fn looks(&self) -> Vec<f32> {
        look::all(&self.st, self.sets)
    }
    /// the bodies' rest joints (three floats a bone, a body after another)
    pub fn joints(&self) -> Vec<f32> {
        self.st.heads.iter().flatten().flatten().copied().collect()
    }
    /// the rows, as halves, where they lie in this module's memory
    pub fn texels_at(&self) -> *const u16 {
        self.out.as_ptr()
    }
    pub fn texels_len(&self) -> usize {
        self.out.len()
    }
}

/// The same file kept, for a pose at a time: Adam's playground, the People window and the tools (src/human/rig/clips.ts).
#[wasm_bindgen]
pub struct Motions {
    st: store::Store,
}

#[wasm_bindgen]
impl Motions {
    #[wasm_bindgen(constructor)]
    pub fn new(file: &[u8]) -> Result<Motions, String> {
        Ok(Motions { st: store::Store::read(file)? })
    }
    /// clip `k`'s flags (store.rs F_*), and the legs that go with it if it is a seated one (a bit a pose)
    pub fn flags(&self, k: usize) -> u32 {
        self.st.clips[k].flags as u32
    }
    pub fn legs(&self, k: usize) -> u32 {
        self.st.clips[k].legs
    }
    /// Clip `k` at frame `f` (30 a second, whole or between two) as the rig's 18 matrices, 3 x 4 by rows, the head as large as
    /// it is. A seated one: on a seat `high` m high, with the legs of pose `legs` (none given, -1: the first it goes with),
    /// its feet on the ground
    pub fn pose(&self, k: usize, f: f32, legs: i32, high: f32) -> Vec<f32> {
        let (st, c) = (&self.st, &self.st.clips[k]);
        let at = if c.loops() { (f / c.len as f32).rem_euclid(1.0) } else { f / (c.len.max(2) - 1) as f32 };
        let mut l = store::Local::default();
        st.pose(c, at, &mut l);
        let (mut rot, mut pos) = ([[0.0f32; 4]; store::NB], [[0.0f32; 3]; store::NB]);
        let rig = &st.heads[0];
        store::fk(&l, rig, rig, &mut rot, &mut pos);
        if c.flags & store::F_SEATED != 0 && !st.poses.is_empty() {
            let p = if legs >= 0 { legs as usize } else { c.legs.trailing_zeros() as usize }.min(st.poses.len() - 1);
            let step = seat::step_of(high);
            // (the hip joints over the seat, the upper body carried by them: rows.rs, sit.rs)
            let mid = seat::middle(rig);
            let by = sub(mul(add(pos[11], pos[14]), 0.5), mid);
            let down = mid[1] - seat::joints(&st.poses[p], step);
            pos.iter_mut().for_each(|v| *v = sub(sub(*v, by), [0.0, down, 0.0]));
            for (i, (at, q)) in seat::legs(&st.poses[p], step, rig, rig).iter().enumerate() {
                (pos[11 + i], rot[11 + i]) = (sub(*at, [0.0, down, 0.0]), *q);
            }
        }
        let mut out = Vec::with_capacity(store::NB * 12);
        for b in 0..store::NB {
            let m = mat(rot[b]);
            let t = sub(pos[b], mv(&m, rig[b]));
            for i in 0..3 {
                out.extend([m[i][0], m[i][1], m[i][2], t[i]]);
            }
        }
        out
    }
}

/// One person set down by hand (the People window, playground/hold.html): the row of legs of pose `pose` on a seat `high` m
/// high, from 1 on, and how high their hip joints are then over the floor (m); `seats`: Clips::seats
#[wasm_bindgen]
pub fn seat_at(seats: &[f32], pose: usize, high: f32) -> Vec<f32> {
    let n = seats[0] as usize;
    let poses: Vec<seat::Pose> = seats[1..1 + n * 4].chunks_exact(4).map(|q| seat::Pose { ground: q[0] > 0.5, narrow: q[1] > 0.5, from: q[2], feet: Default::default() }).collect();
    let step = seat::step_of(high);
    vec![seat::row(&poses, pose, step) as f32, seat::joints(&poses[pose], step)]
}
