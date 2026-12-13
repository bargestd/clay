//! Adam's live cloth (src/human/wardrobe/runtime/live.ts, ADR-0043) in Rust, bit for bit (Adam at scale, 13 Dec 2026;
//! Kobina: "rust/wasm from TS is very important to me. Migrate all we can"): LiveOutfit and everything it runs for its
//! setup, its poses, its steps, its tuning and its reset, the same numbers to the last bit on the same messages. The
//! maths in f64 as JavaScript's numbers are, in the TypeScript's order of operations; f32 where it stores into a
//! Float32Array (the render out); the page's own Math.sin, cos, atan2 and pow (jsmath.rs); V8's Math.hypot, Math.round,
//! Math.min/max and ToInt32; the Maps' and Sets' orders where an order is read. Kobina's values (LIVE) as they are.
//!
//! The worker's glue stays in TypeScript (liveWorker.ts: the messages, a slow frame's parts, the replies), and so does
//! the page's (liveCloth.ts). The wrapper src/human/wardrobe/runtime/liveWasm.ts gives this the calls LiveOutfit has.
//!
//! Besides live.ts: each garment's wrinkle field on its rendered frame (wrinkleField.ts, by clothrender.rs's code copied
//! byte for byte: wrinkle.rs), so the page need not work it out for the live cloth's frames.
//!
//! No allocation in a step: the state lives here, the page's arrays come in through buffers kept here (`buf_a`,
//! `buf_b`) and the frames go out through views on this memory (`out_pos_ptr`, `out_nrm_ptr`, `wrinkle_ptr`).
use wasm_bindgen::prelude::*;

mod body;
mod cells;
mod garment;
mod geom;
pub mod jsmath;
mod outfit;
mod wrinkle;

use body::Body;
use garment::{Air, Spec};
use outfit::Outfit;

/// a garment's wrinkle rest (made at setup from its fitted positions, UVs and triangles) and its triangles
struct Wr {
    rest: wrinkle::Rest,
    index: Vec<u32>,
}

/// an outfit's live cloth (live.ts LiveOutfit), made garment by garment: `new` with the body, `add_garment` or
/// `add_none` for each spec in order, then `layers`
#[wasm_bindgen]
pub struct LiveOutfit {
    o: Outfit,
    wr: Vec<Option<Wr>>,
    /// the page's arrays in (a pose's body, a guide), kept for the next
    a: Vec<f32>,
    b: Vec<f32>,
    /// `only` (a worker's garments), set when it changes
    only: Vec<u32>,
    /// a render's positions and normals, its wrinkle field and that's weights
    out_pos: Vec<f32>,
    out_nrm: Vec<f32>,
    wr_out: Vec<f32>,
    wr_sum: Vec<f32>,
    wr_most: f64,
}

#[wasm_bindgen]
impl LiveOutfit {
    /// the body (LiveBodyMesh): its vertices, normals, skin triangles and each vertex's region (none: unknown)
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], nrm: &[f32], tri: &[u32], part: Option<Vec<u8>>) -> LiveOutfit {
        jsmath::init();
        LiveOutfit {
            o: Outfit::new(Body::new(pos.to_vec(), nrm.to_vec(), tri, part)),
            wr: Vec::new(),
            a: Vec::new(),
            b: Vec::new(),
            only: Vec::new(),
            out_pos: Vec::new(),
            out_nrm: Vec::new(),
            wr_out: Vec::new(),
            wr_sum: Vec::new(),
            wr_most: f64::NAN,
        }
    }

    /// a garment simulated (LiveSpec). `carry`: 1 its opening, 2 its rest, 4 the shoes not carrying it (each
    /// `carry.x === false`); `weight` none when not a number; `uvs` its render UVs (2 a vertex) for its wrinkle field
    #[allow(clippy::too_many_arguments)]
    pub fn add_garment(
        &mut self,
        positions: &[f32],
        index: &[u32],
        rigid: Vec<u8>,
        support: &[u32],
        stiffness: f64,
        weight: Option<f64>,
        carry: u32,
        shod: Option<Vec<u32>>,
        taped: Option<Vec<u32>>,
        worn: Option<Vec<u32>>,
        pins: Option<Vec<u32>>,
        unpins: Option<Vec<u32>>,
        uvs: Option<Vec<f32>>,
    ) {
        let s = Spec {
            positions,
            index,
            rigid,
            support,
            stiffness,
            weight,
            opening: carry & 1 == 0,
            rest: carry & 2 == 0,
            shoes: carry & 4 == 0,
            shod,
            taped,
            worn,
            pins,
            unpins,
        };
        self.o.add(Some(&s));
        self.wr.push(uvs.map(|uv| Wr { rest: wrinkle::wrinkle_rest(positions, &uv, index), index: index.to_vec() }));
    }
    /// a garment left as fitted (a null spec)
    pub fn add_none(&mut self) {
        self.o.add(None);
        self.wr.push(None);
    }
    /// the garments made: their layers (the rest of LiveOutfit's constructor)
    pub fn layers(&mut self) {
        self.o.layers();
    }

    /// the garments (specs), and whether the `i`th is simulated
    pub fn garments(&self) -> usize {
        self.o.garments.len()
    }
    pub fn has(&self, i: usize) -> bool {
        matches!(self.o.garments.get(i), Some(Some(_)))
    }

    /// a buffer of `n` floats for the page's array in (`a`, `b`): its place in this memory (good until the next call)
    pub fn buf_a(&mut self, n: usize) -> *mut f32 {
        self.a.clear();
        self.a.resize(n, 0.0);
        self.a.as_mut_ptr()
    }
    pub fn buf_b(&mut self, n: usize) -> *mut f32 {
        self.b.clear();
        self.b.resize(n, 0.0);
        self.b.as_mut_ptr()
    }
    /// the body posed: its positions in `a`, its normals in `b` (LiveOutfit.setBody)
    pub fn set_body(&mut self) {
        self.o.set_body(&self.a, &self.b);
    }
    /// the `i`th garment's skinned place now: its render positions in `a` (LiveGarment.setGuide)
    pub fn set_guide(&mut self, i: usize) {
        if let Some(Some(g)) = self.o.garments.get_mut(i) {
            g.set_guide(&self.a);
        }
    }
    pub fn reset(&mut self) {
        self.o.reset();
    }
    /// the `i`th garment's cloth tuned (LiveGarment.tune)
    pub fn tune(&mut self, i: usize, stiffness: f64, weight: Option<f64>) {
        if let Some(Some(g)) = self.o.garments.get_mut(i) {
            g.tune(stiffness, weight);
        }
    }

    /// the garments a step steps from now (a worker's `own`), for `step_only` and `asleep_only`
    pub fn set_only(&mut self, only: &[u32]) {
        self.only.clear();
        self.only.extend_from_slice(only);
    }
    /// a frame (LiveOutfit.step): the air's wind, gust, clock and its acceleration (`accel` false: none); all garments
    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, dt: f64, wx: f64, wy: f64, wz: f64, gust: f64, time: f64, accel: bool, ax: f64, ay: f64, az: f64, t0: f64, t1: f64) {
        let air = Air { wind: [wx, wy, wz], gust, time, accel: if accel { Some([ax, ay, az]) } else { None } };
        self.o.step(dt, &air, None, t0, t1);
    }
    /// a frame of the garments set by `set_only`
    #[allow(clippy::too_many_arguments)]
    pub fn step_only(&mut self, dt: f64, wx: f64, wy: f64, wz: f64, gust: f64, time: f64, accel: bool, ax: f64, ay: f64, az: f64, t0: f64, t1: f64) {
        let air = Air { wind: [wx, wy, wz], gust, time, accel: if accel { Some([ax, ay, az]) } else { None } };
        let only = std::mem::take(&mut self.only);
        self.o.step(dt, &air, Some(&only), t0, t1);
        self.only = only;
    }
    /// nothing has moved for a while (LiveOutfit.asleepOf): all garments, or those set by `set_only`
    pub fn asleep(&self) -> bool {
        self.o.asleep_of(None)
    }
    pub fn asleep_only(&self) -> bool {
        self.o.asleep_of(Some(&self.only))
    }

    /// the `i`th garment's points simulated, its carried points as render vertices and their share
    pub fn free_count(&self, i: usize) -> usize {
        match self.o.garments.get(i) {
            Some(Some(g)) => g.free_count(),
            _ => 0,
        }
    }
    pub fn carried(&self, i: usize) -> Vec<u32> {
        let mut out = Vec::new();
        if let Some(Some(g)) = self.o.garments.get(i) {
            g.carried_render(&mut out);
        }
        out
    }
    pub fn carried_share(&self, i: usize) -> f64 {
        match self.o.garments.get(i) {
            Some(Some(g)) => g.carried_share(),
            _ => 0.0,
        }
    }
    /// its frames still, last move (m), seconds calm
    pub fn quiet(&self, i: usize) -> i32 {
        match self.o.garments.get(i) {
            Some(Some(g)) => g.quiet,
            _ => 0,
        }
    }
    pub fn moved(&self, i: usize) -> f64 {
        match self.o.garments.get(i) {
            Some(Some(g)) => g.moved,
            _ => 0.0,
        }
    }
    pub fn calm(&self, i: usize) -> f64 {
        match self.o.garments.get(i) {
            Some(Some(g)) => g.calm,
            _ => 0.0,
        }
    }

    /// the `i`th garment's cloth now as render positions and normals (LiveGarment.render), `n` floats each (zeros
    /// past its render vertices, as a new Float32Array): read at `out_pos_ptr` and `out_nrm_ptr`
    pub fn render(&mut self, i: usize, n: usize) {
        self.out_pos.clear();
        self.out_pos.resize(n, 0.0);
        self.out_nrm.clear();
        self.out_nrm.resize(n, 0.0);
        if let Some(Some(g)) = self.o.garments.get_mut(i) {
            g.render(&mut self.out_pos, &mut self.out_nrm);
        }
    }
    pub fn out_pos_ptr(&self) -> *const f32 {
        self.out_pos.as_ptr()
    }
    pub fn out_nrm_ptr(&self) -> *const f32 {
        self.out_nrm.as_ptr()
    }
    /// the `i`th garment's wrinkle field on its last render (wrinkleField.ts wrinkleField on the rendered positions
    /// against wrinkleRest of its fitted positions, UVs and triangles): 3 a render vertex at `wrinkle_ptr`; its UVs'
    /// metres a unit back (the rest's uvScale), NaN when it was given no UVs
    pub fn wrinkle(&mut self, i: usize) -> f64 {
        let nv = self.out_pos.len() / 3;
        self.wr_out.clear();
        self.wr_out.resize(3 * nv, 0.0);
        self.wr_sum.clear();
        self.wr_sum.resize(nv, 0.0);
        match self.wr.get(i) {
            Some(Some(w)) => {
                self.wr_most = wrinkle::wrinkle_field(&w.rest, &self.out_pos, &w.index, &mut self.wr_out, &mut self.wr_sum);
                w.rest.uv_scale
            }
            _ => {
                self.wr_most = f64::NAN;
                f64::NAN
            }
        }
    }
    pub fn wrinkle_ptr(&self) -> *const f32 {
        self.wr_out.as_ptr()
    }
    /// the floats at `wrinkle_ptr` (3 a render vertex of the last render)
    pub fn wrinkle_len(&self) -> usize {
        self.wr_out.len()
    }
    /// the last `wrinkle`'s largest squeeze (wrinkleField's answer; NaN: none), for a check
    pub fn wrinkle_most(&self) -> f64 {
        self.wr_most
    }
}
