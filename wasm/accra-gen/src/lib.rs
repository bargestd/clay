//! Accra Flight geometry kernels (WebAssembly).
//!
//! M0 holds the building-extrusion kernel used for the TypeScript-vs-wasm A/B: terrain-sampled bases, walls with
//! metre-space facade UVs, earcut roofs with courtyards. It mirrors `src/gen/kernelTs.ts` line for line so the
//! comparison measures the runtime, not the algorithm. M5 adds the straight skeleton and roof builders here.

use earcut::Earcut;
use wasm_bindgen::prelude::*;

pub mod balcony;
pub mod balcony_select;
pub mod crash;
pub mod cuts;
pub mod fence;
pub mod forecourts;
pub mod fracture;
pub mod fuelfaces;
pub mod lamplight;
pub mod landmark;
pub mod nearkit;
pub mod roadlook;
pub mod roads;
pub mod occluders;
pub mod roof;
pub mod shells;
pub mod skeleton;
pub mod solids;
pub mod walls;
pub mod yard;
pub mod yardplants;
// (the ground's height, held once a worker in this module: its exports go out with these)
pub use accra_ground::{crossings::RailCrossings, GroundBed, GroundMesh, GroundTerrain};

struct Grid {
    data: Vec<u16>,
    w: usize,
    h: usize,
    x0: f64,
    y0: f64,
    x1: f64,
    y1: f64,
    res: f64,
}

impl Grid {
    #[inline]
    fn sample(&self, x: f64, y: f64) -> f64 {
        let mut fx = (x - self.x0) / self.res - 0.5;
        let mut fy = (self.y1 - y) / self.res - 0.5;
        fx = accra_ground::small::clamp(fx, 0.0, self.w as f64 - 1.001);
        fy = accra_ground::small::clamp(fy, 0.0, self.h as f64 - 1.001);
        let i = fx as usize;
        let j = fy as usize;
        let tx = fx - i as f64;
        let ty = fy - j as f64;
        let o = j * self.w + i;
        let a = &self.data;
        (a[o] as f64 * (1.0 - tx) + a[o + 1] as f64 * tx) * (1.0 - ty)
            + (a[o + self.w] as f64 * (1.0 - tx) + a[o + self.w + 1] as f64 * tx) * ty
    }
}

#[wasm_bindgen]
pub struct Extruder {
    detail: Grid,
    ring: Grid,
    h_offset: f64,
    h_step: f64,
    pos: Vec<f32>,
    uv: Vec<f32>,
    idx: Vec<u32>,
    earcut: Earcut<f64>,
    tris: Vec<u32>,
    flat: Vec<[f64; 2]>,
    holes: Vec<u32>,
    ring_buf: Vec<f64>,
}

#[wasm_bindgen]
impl Extruder {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(detail: &[u16], dw: usize, dh: usize, dbounds: &[f64], dres: f64,
               ring: &[u16], rw: usize, rh: usize, rbounds: &[f64], rres: f64, h_offset: f64, h_step: f64) -> Extruder {
        let g = |data: &[u16], w, h, b: &[f64], res| Grid { data: data.to_vec(), w, h, x0: b[0], y0: b[1], x1: b[2], y1: b[3], res };
        Extruder {
            detail: g(detail, dw, dh, dbounds, dres),
            ring: g(ring, rw, rh, rbounds, rres),
            h_offset, h_step,
            pos: Vec::new(), uv: Vec::new(), idx: Vec::new(),
            earcut: Earcut::new(), tris: Vec::new(), flat: Vec::new(), holes: Vec::new(), ring_buf: Vec::new(),
        }
    }

    #[inline]
    fn height_at(&self, x: f64, y: f64) -> f64 {
        let d = &self.detail;
        let g = if x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1 { d } else { &self.ring };
        self.h_offset + g.sample(x, y) * self.h_step
    }

    /// Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
    #[allow(clippy::too_many_arguments)]
    pub fn extrude(&mut self, rings: &[u8], ring_len: &[u16], verts: &[i32], heights_dm: &[u16], ox: f64, oy: f64, quant: f64) -> u32 {
        self.pos.clear();
        self.uv.clear();
        self.idx.clear();
        let mut r = 0usize; // ring cursor
        let mut v = 0usize; // vertex cursor (pairs)
        for (b, &nr) in rings.iter().enumerate() {
            let nr = nr as usize;
            let h = (heights_dm[b] as f64 / 10.0).max(2.5);
            // outer ring, counter-clockwise
            let n0 = ring_len[r] as usize;
            self.ring_buf.clear();
            let (mut sx, mut sy) = (0.0, 0.0);
            for k in 0..n0 {
                let x = ox + verts[(v + k) * 2] as f64 * quant;
                let y = oy + verts[(v + k) * 2 + 1] as f64 * quant;
                self.ring_buf.push(x);
                self.ring_buf.push(y);
                sx += x;
                sy += y;
            }
            let mut a2 = 0.0;
            for k in 0..n0 {
                let k2 = (k + 1) % n0;
                a2 += self.ring_buf[2 * k] * self.ring_buf[2 * k2 + 1] - self.ring_buf[2 * k2] * self.ring_buf[2 * k + 1];
            }
            if a2 < 0.0 {
                reverse(&mut self.ring_buf, n0);
            }
            let (cx, cy) = (sx / n0 as f64, sy / n0 as f64);
            let g = self.height_at(cx, cy);
            let mut gmin = g;
            for k in 0..n0 {
                gmin = gmin.min(self.height_at(self.ring_buf[2 * k], self.ring_buf[2 * k + 1]));
            }
            let yt = g + h;
            let yb = gmin - 0.6;
            // walls for every ring
            let mut vv = v;
            for rr in 0..nr {
                let n = ring_len[r + rr] as usize;
                let mut rx: Vec<f64> = Vec::new();
                let src: &[f64] = if rr == 0 {
                    &self.ring_buf
                } else {
                    for k in 0..n {
                        rx.push(ox + verts[(vv + k) * 2] as f64 * quant);
                        rx.push(oy + verts[(vv + k) * 2 + 1] as f64 * quant);
                    }
                    let mut a = 0.0;
                    for k in 0..n {
                        let k2 = (k + 1) % n;
                        a += rx[2 * k] * rx[2 * k2 + 1] - rx[2 * k2] * rx[2 * k + 1];
                    }
                    if a > 0.0 {
                        reverse(&mut rx, n);
                    }
                    &rx
                };
                let w0 = (self.pos.len() / 3) as u32;
                let mut u = 0.0f64;
                for k in 0..=n {
                    let kk = k % n;
                    if k > 0 {
                        let pk = k - 1;
                        u += ((src[2 * kk] - src[2 * pk]).powi(2) + (src[2 * kk + 1] - src[2 * pk + 1]).powi(2)).sqrt();
                    }
                    let (x, y) = (src[2 * kk], src[2 * kk + 1]);
                    self.pos.extend_from_slice(&[x as f32, yb as f32, -y as f32, x as f32, yt as f32, -y as f32]);
                    self.uv.extend_from_slice(&[u as f32, (yb - g) as f32, u as f32, (yt - g) as f32]);
                }
                for k in 0..n as u32 {
                    let b0 = w0 + 2 * k;
                    self.idx.extend_from_slice(&[b0, b0 + 2, b0 + 3, b0, b0 + 3, b0 + 1]);
                }
                vv += n;
            }
            // flat roof with courtyards
            self.flat.clear();
            self.holes.clear();
            let base = (self.pos.len() / 3) as u32;
            for k in 0..n0 {
                let (x, y) = (self.ring_buf[2 * k], self.ring_buf[2 * k + 1]);
                self.flat.push([x, y]);
                self.pos.extend_from_slice(&[x as f32, yt as f32, -y as f32]);
                self.uv.extend_from_slice(&[0.0, (yt - g) as f32]);
            }
            let mut hv = v + n0;
            for rr in 1..nr {
                self.holes.push(self.flat.len() as u32);
                let n = ring_len[r + rr] as usize;
                for k in 0..n {
                    let x = ox + verts[(hv + k) * 2] as f64 * quant;
                    let y = oy + verts[(hv + k) * 2 + 1] as f64 * quant;
                    self.flat.push([x, y]);
                    self.pos.extend_from_slice(&[x as f32, yt as f32, -y as f32]);
                    self.uv.extend_from_slice(&[0.0, (yt - g) as f32]);
                }
                hv += n;
            }
            self.earcut.earcut(self.flat.iter().copied(), &self.holes, &mut self.tris);
            for t in self.tris.chunks_exact(3) {
                let (a, bb, c) = (base + t[0], base + t[1], base + t[2]);
                // wind to face +Y
                let ax = self.pos[a as usize * 3];
                let az = self.pos[a as usize * 3 + 2];
                let cyv = (self.pos[bb as usize * 3 + 2] - az) * (self.pos[c as usize * 3] - ax)
                    - (self.pos[bb as usize * 3] - ax) * (self.pos[c as usize * 3 + 2] - az);
                if cyv >= 0.0 { self.idx.extend_from_slice(&[a, bb, c]); } else { self.idx.extend_from_slice(&[a, c, bb]); }
            }
            for rr in 0..nr {
                v += ring_len[r + rr] as usize;
            }
            r += nr;
        }
        (self.pos.len() / 3) as u32
    }

    pub fn positions(&self) -> Vec<f32> { self.pos.clone() }
    pub fn uvs(&self) -> Vec<f32> { self.uv.clone() }
    pub fn indices(&self) -> Vec<u32> { self.idx.clone() }
    pub fn index_count(&self) -> u32 { self.idx.len() as u32 }
}

fn reverse(a: &mut [f64], n: usize) {
    for k in 0..n / 2 {
        let o = n - 1 - k;
        a.swap(2 * k, 2 * o);
        a.swap(2 * k + 1, 2 * o + 1);
    }
}

// ------------------------------------------------------------------------------------------------ M5: building shells
use roof::{Bld, Roofer};

/// Walls and roofs of a chunk's buildings (straight-skeleton roofs, parapets, eaves). The caller decides what to build
/// (style, pitch, colours, heights) per building; this builds the geometry. See `roof.rs` for the output layout.
#[wasm_bindgen]
pub struct BuildingMesher {
    roofer: Roofer,
    /// the openings' tag (set_open_tag): the chunk's ci & 15 | cj & 15 << 4, and the index the first building takes
    open_tag: u32,
    open_base: u32,
    /// the loggias of the next `add` (set_cuts): cuts.rs CUT_STRIDE floats each
    cuts: Vec<f32>,
}

pub const PARAM_STRIDE: usize = 12;
pub const BYTE_STRIDE: usize = 12;

#[wasm_bindgen]
impl BuildingMesher {
    #[wasm_bindgen(constructor)]
    pub fn new() -> BuildingMesher {
        BuildingMesher { roofer: Roofer::new(), open_tag: 0, open_base: 0, cuts: Vec::new() }
    }

    pub fn clear(&mut self) {
        self.roofer.clear();
    }

    /// The openings' tag every vertex of the next `add` carries (roof.rs Mesh::open): `tag` the chunk's ci & 15 |
    /// (cj & 15) << 4, `base` the index the first building of the input takes in the chunk's openings records
    /// (src/gen/openings.ts). A building whose index is 4096 or more gets no record (its vertices say none).
    pub fn set_open_tag(&mut self, tag: u32, base: u32) {
        self.open_tag = tag;
        self.open_base = base;
    }

    /// The parts pass (Quality.roofParts, roof.rs roofparts): with `on`, `add` emits each pitched roof's parts (caps,
    /// flashing, fascia, gutters, downpipes) in place of its shell. Then `params[11]` holds the parts' bits, the wall
    /// colour the fascia's and `params[6]` the lowest ground under the house (the downpipes' feet).
    /// The loggias of the next `add`'s buildings (src/gen/balconies.ts balconyCuts): 7 floats a hole, the building's
    /// index in the input, its outer-ring edge, u0 and u1 along the edge (m), y0 and y1 (absolute), the recess's depth.
    /// They stay until set again (an empty array clears them); the parts pass ignores them.
    pub fn set_cuts(&mut self, cuts: &[f32]) {
        self.cuts.clear();
        self.cuts.extend_from_slice(cuts);
    }

    pub fn set_parts_mode(&mut self, on: bool) {
        self.roofer.parts_mode = on;
    }

    /// `rings`: rings per building; `ring_len`: vertices per ring; `verts`: x, y pairs in `quant` units relative to
    /// (ox, oy). `params` (f32 x 12 per building): style, pitch, overhang, maxRise, yBase, yEave, yGround, parapet,
    /// uOff, front edge, party-wall mask, parts bits (style < 0 skips the building; a secret roof's maxRise is its open
    /// deck for the water tanks, roof.rs Bld::tank_deck). `bytes` (u8 x 12): wall rgb, roof rgb, wall class, roof class, type, floors, seed, roof kind and age.
    #[allow(clippy::too_many_arguments)]
    pub fn add(&mut self, rings: &[u8], ring_len: &[u16], verts: &[i32], params: &[f32], bytes: &[u8], ox: f64, oy: f64, quant: f64) {
        let roofer = &mut self.roofer;
        roofer.straw.origin = [ox, oy];
        let (tag, base) = (self.open_tag, self.open_base);
        let cuts = &self.cuts;
        each_bld(rings, ring_len, verts, params, bytes, ox, oy, quant, |i, b| {
            let k = base + i as u32;
            if !cuts.is_empty() {
                cuts::cuts_of(cuts, i, &mut roofer.cuts);
            }
            roofer.mesh.cur_open = if k < 4096 { [255, (k & 255) as u8, ((k >> 8) as u8 & 15) | ((tag as u8 & 15) << 4), ((tag >> 4) as u8 & 15) | 128] } else { [255, 0, 0, 0] };
            roofer.add(b);
            roofer.cuts.clear();
        });
        self.roofer.mesh.cur_open = [255, 0, 0, 0];
    }

    /// Where each secret roof leaves its slab open for the water tanks (roof.rs Roofer::tank_deck_of), for the same
    /// input as `add` (builds nothing): 7 floats a building, the deck's corner x, y, the unit way back along the edge
    /// into it, the unit way along the edge out of it (the square is corner + s * back + t * along, s and t in 0 to
    /// side), and the side; side 0 where there is none.
    #[allow(clippy::too_many_arguments)]
    pub fn tank_decks(&mut self, rings: &[u8], ring_len: &[u16], verts: &[i32], params: &[f32], bytes: &[u8], ox: f64, oy: f64, quant: f64) -> Vec<f32> {
        let mut out = vec![0f32; rings.len() * 7];
        let roofer = &mut self.roofer;
        let parts = roofer.parts_mode;
        roofer.parts_mode = false;
        each_bld(rings, ring_len, verts, params, bytes, ox, oy, quant, |i, b| {
            if let Some(d) = roofer.tank_deck_of(b) {
                out[i * 7..i * 7 + 7].copy_from_slice(&[d.corner[0] as f32, d.corner[1] as f32, d.back[0] as f32, d.back[1] as f32, d.along[0] as f32, d.along[1] as f32, d.side as f32]);
            }
        });
        roofer.parts_mode = parts;
        out
    }

    pub fn vertex_count(&self) -> u32 {
        self.roofer.mesh.vertex_count()
    }
    pub fn index_count(&self) -> u32 {
        self.roofer.mesh.idx.len() as u32
    }
    pub fn positions(&self) -> Vec<f32> {
        self.roofer.mesh.pos.clone()
    }
    pub fn uvs(&self) -> Vec<f32> {
        self.roofer.mesh.uv.clone()
    }
    pub fn colors(&self) -> Vec<u8> {
        self.roofer.mesh.col.clone()
    }
    pub fn styles(&self) -> Vec<u8> {
        self.roofer.mesh.sty.clone()
    }
    /// Per vertex [wall segment length (0.25 m), edge class, segment hash, 0].
    pub fn walls(&self) -> Vec<u8> {
        self.roofer.mesh.wall.clone()
    }
    /// Per vertex the openings' tag (roof.rs Mesh::open).
    pub fn opens(&self) -> Vec<u8> {
        self.roofer.mesh.open.clone()
    }
    pub fn indices(&self) -> Vec<u32> {
        self.roofer.mesh.idx.clone()
    }
    /// Low and Medium (src/gen/plainThatch.ts): the shells made so far with the plain shells' texture coordinates
    /// (src/gen/buildings.ts) in place of the kernel's, for the houses with thatch there (thatch_shell.rs)
    pub fn plain_uvs(&mut self) {
        roof::thatch::plain_uvs(&mut self.roofer.mesh);
    }
    /// The thatch roofs' straw of a parts pass (roof.rs thatch): how many indices it has (0: no house has it), and its
    /// buffers in the hand-built models' layout, in plan relative to the last `add`'s (ox, oy).
    pub fn straw_count(&self) -> u32 {
        self.roofer.straw.idx.len() as u32
    }
    /// where its plan is from (local metres), and its bounds about there (three.js axes: the least, then the most)
    pub fn straw_origin(&self) -> Vec<f64> {
        self.roofer.straw.origin.to_vec()
    }
    pub fn straw_bounds(&self) -> Vec<f32> {
        self.roofer.straw.bounds().to_vec()
    }
    pub fn straw_positions(&self) -> Vec<f32> {
        self.roofer.straw.pos.clone()
    }
    pub fn straw_normals(&self) -> Vec<f32> {
        self.roofer.straw.nrm.clone()
    }
    pub fn straw_uvs(&self) -> Vec<f32> {
        self.roofer.straw.uv.clone()
    }
    pub fn straw_colors(&self) -> Vec<u8> {
        self.roofer.straw.col.clone()
    }
    pub fn straw_pbr(&self) -> Vec<u8> {
        self.roofer.straw.pbr.clone()
    }
    pub fn straw_indices(&self) -> Vec<u32> {
        self.roofer.straw.idx.clone()
    }
    /// Outcome counts: skeleton, without eaves, hip instead of gable, flat fallback, skillion, skipped.
    pub fn counts(&self) -> Vec<u32> {
        self.roofer.counts.to_vec()
    }
}

impl Default for BuildingMesher {
    fn default() -> Self {
        Self::new()
    }
}

/// The buildings of `BuildingMesher::add`'s input, decoded (rings in world metres, the outer counter-clockwise), each
/// passed to `f` with its index; the ones drawn by someone else (style < 0) and degenerate rings skipped.
#[allow(clippy::too_many_arguments)]
fn each_bld(rings: &[u8], ring_len: &[u16], verts: &[i32], params: &[f32], bytes: &[u8], ox: f64, oy: f64, quant: f64, mut f: impl FnMut(usize, &Bld)) {
    let mut r = 0usize;
    let mut v = 0usize;
    for (bi, &nr) in rings.iter().enumerate() {
        let nr = nr as usize;
        let p = &params[bi * PARAM_STRIDE..(bi + 1) * PARAM_STRIDE];
        let c = &bytes[bi * BYTE_STRIDE..(bi + 1) * BYTE_STRIDE];
        let mut rr: Vec<Vec<[f64; 2]>> = Vec::with_capacity(nr);
        let mut vv = v;
        for k in 0..nr {
            let n = ring_len[r + k] as usize;
            let mut ring: Vec<[f64; 2]> = Vec::with_capacity(n);
            for i in 0..n {
                ring.push([ox + verts[(vv + i) * 2] as f64 * quant, oy + verts[(vv + i) * 2 + 1] as f64 * quant]);
            }
            vv += n;
            // outer ring counter-clockwise, courtyards clockwise
            let a = skeleton::signed_area(&ring);
            if (k == 0 && a < 0.0) || (k > 0 && a > 0.0) {
                ring.reverse();
            }
            rr.push(ring);
        }
        v = vv;
        r += nr;
        // style < 0: the building is drawn by someone else (an authored building, src/gen/hero)
        if rr[0].len() < 3 || rr[0].len() > 1024 || p[0] < 0.0 {
            continue;
        }
        // (a secret roof's rise comes from its parapet: its maxRise slot carries its open deck for the tanks)
        let secret = p[0] as u8 == roof::STYLE_SECRET || p[0] as u8 == roof::STYLE_SECRET_GABLE;
        let b = Bld {
            rings: rr,
            style: p[0] as u8,
            pitch: p[1] as f64,
            overhang: p[2] as f64,
            max_rise: if secret { 0.0 } else { p[3] as f64 },
            y_base: p[4] as f64,
            y_eave: p[5] as f64,
            y_ground: p[6] as f64,
            parapet: p[7] as f64,
            u_off: p[8] as f64,
            wall_rgb: [c[0], c[1], c[2]],
            roof_rgb: [c[3], c[4], c[5]],
            wall_cls: c[6],
            roof_cls: c[7],
            typ: c[8],
            floors: c[9],
            seed: c[10],
            front: p[9] as u8,
            party: p[10] as u16,
            roof_kind: c[11],
            parts: p[11].max(0.0) as u32,
            tank_deck: if secret { p[3] as f64 } else { 0.0 },
        };
        f(bi, &b);
    }
}
