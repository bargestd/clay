//! Accra Flight's sea on the CPU, in one call a frame (src/render/gpuocean/sea.ts):
//!
//! - `coast`: the waterline near the camera as a table by arclength, traced from the coast field;
//! - `chain`: the wash on the beach, and the sea block that tells everyone else where the water is (`read`);
//! - `waves`: the waves' height at a place;
//! - `plain`: that block for the plain sheet of Low and Medium; `plainwind`: the picture of the wind's waves that sheet is shaded with;
//! - `blocks`: the surface grid's blocks in view;
//! - `buoy`: what floats, in the place worker; `hull`: the boats the sea is kept out of;
//! - `bed`: a beach's bed, and what a stretch of shore is like (wasm/accra-ground takes this one too);
//! - `froth`: the plates the surf's foam is drawn with, made once at load;
//! - `craft_table`: what each craft is in numbers, her hull, her seats, her motor (as `craft::kind`), for the physics too;
//! - `craft`: the canoes and the jet skis as models, near, middle and far, for the place worker; `levels`: which of those each
//!   placement is drawn with, on the page;
//! - `reefrock`: the rocks of the sea bed as models, near, middle and far, for the place worker;
//! - `catch`: the fish the canoes bring in, in heaps and pans, near, middle and far, for the place worker;
//! - `seamodels`: the plants of the sea and the rivers and our own fish as models, near, middle and far, for the place worker;
//! - `river_life`: what is in a river besides its water (rocks, plants, fish), for the rivers' worker;
//! - `windsea`: the short waves the wind raises, as the spectrum a compute pass sets moving (windsea.wgsl);
//! - `surf`, `swell`, `shore`: the waves that come in over the beach's bed and break there (Quality.surf).
//!
//! All but the last three lines' was JavaScript until 23 Dec 2026 and gives the same bits (tools/sea/washcheck.mjs).
pub mod bed;
pub mod coast;
pub mod craft;
pub mod craft_table;
pub mod fleet;
pub mod froth;
pub mod js;
pub mod sheet;
pub mod rock;
pub mod hull;
pub mod plain;
pub mod plainwind;
pub mod read;
pub mod shore;
pub mod surf;
pub mod swell;
pub mod view;
pub mod waves;
pub mod windsea;

#[cfg(feature = "wasm")]
pub mod blocks;
#[cfg(feature = "wasm")]
pub mod buoy;
#[cfg(feature = "wasm")]
pub mod chain;
#[cfg(feature = "wasm")]
pub mod levels;
pub mod heard;
#[cfg(feature = "wasm")]
pub mod life;
#[cfg(feature = "wasm")]
pub mod river_life;
#[cfg(feature = "wasm")]
pub mod seamodels;
#[cfg(feature = "wasm")]
pub mod lod;
#[cfg(feature = "wasm")]
pub mod noise;
#[cfg(feature = "wasm")]
pub mod grid;
#[cfg(feature = "wasm")]
pub mod frame;
#[cfg(feature = "wasm")]
pub mod reefrock;
#[cfg(feature = "wasm")]
pub mod catch;
#[cfg(feature = "wasm")]
pub mod driven;
#[cfg(feature = "wasm")]
pub mod run;
#[cfg(feature = "wasm")]
pub mod splashes;
#[cfg(feature = "wasm")]
pub mod spray;

#[cfg(feature = "wasm")]
mod page {
    use crate::{bed, blocks, buoy, chain, coast, craft, froth, hull, levels, lod, plain, run, spray, shore, surf, swell, waves, windsea};
    use std::rc::Rc;
    use wasm_bindgen::prelude::*;

    /// what the page writes for a frame (src/render/gpuocean/sea.ts IN)
    const IN: usize = 209;
    const MATRIX: usize = 16;
    const COPIES: usize = 32;
    const LAYERS: usize = 52;
    /// the tide, how far off the shore the camera is (less than 0 on land; NaN not known) and how sheltered its water; and whether the
    /// grid is drawn in about it (blocks.rs)
    const SURF: usize = 100;
    /// the wind's waves as they are drawn (src/render/gpuocean/windsea.ts `now`; how steep at 0: there are none)
    const WIND: usize = 104;
    /// pixels a metre takes a metre off, and how many a cell is to be (lod.rs Sight)
    const SEEN: usize = 110;
    /// and the boats the water is kept out of: a middle and a reach each (hull.rs seen)
    const BOATS: usize = 112;
    /// and what their wakes lie on: boxes in the world, least x and z and most (run.rs boxes; lod.rs Boats)
    const WAKES: usize = 144;
    /// how plainly what is far off is drawn (Quality.seaPlain; lod.rs Sight)
    const PLAIN: usize = 208;
    /// the shore's two meshes go this far either way (m), and the wash's ribbon this far off the shore and up the beach
    const ALONG: f64 = 172.0;
    const WASHED: [f64; 2] = [-24.0, 18.0];
    /// the wind's waves are asked for the eye's own level while it is this near the water (m)
    const NEAR: f64 = 5.0;
    /// what it reads back (sea.ts OUT)
    const OUT: usize = 38;
    /// the surf's own mesh goes this far off the shore (surf.wgsl SHEET_OUT)
    const SHEET_OUT: f64 = 110.0;
    /// and is not there at all where it would reach no farther than this round its middle: its waves only rise 45 m in from its rim
    const SHEET_LEAST: f64 = 45.0;
    /// the wash is, a little of it, wherever its shore is near
    const FILM_LEAST: f64 = 8.0;
    /// the seconds between looks at where on the coast the camera is
    const FOLLOW_EVERY: f64 = 0.3;

    /// a plate of the foam's (froth.rs) with its smaller copies: 0 the bubbles, 1 the foam's four layers, 2 the torn water of the boats'
    /// spray (bytes)
    #[wasm_bindgen]
    pub fn froth_plate(which: usize) -> Vec<u8> { match which { 0 => froth::bubbles(), 1 => froth::plates(), _ => froth::film() } }
    /// their sides, texels
    #[wasm_bindgen]
    pub fn froth_sizes() -> Vec<usize> { vec![froth::BUBBLES, froth::MATS, froth::LAYERS, froth::FILM] }

    /// the wind's own short waves (windsea.rs): each one's start; and for the shader a sheet's side (m), how its tile lies against
    /// the wind (radians), its longest and its shortest wave (m), four numbers a sheet
    #[wasm_bindgen]
    pub fn windsea_start() -> Vec<f32> { windsea::start() }
    #[wasm_bindgen]
    pub fn windsea_sheets() -> Vec<f64> { windsea::SHEET.concat() }

    /// the wave noise, the same for every instance
    #[wasm_bindgen]
    pub struct SeaNoise(Rc<waves::Noise>);
    #[wasm_bindgen]
    impl SeaNoise {
        #[wasm_bindgen(constructor)]
        pub fn new(size: usize) -> SeaNoise { SeaNoise(Rc::new(waves::Noise::new(size))) }
        /// all of them, for another instance
        pub fn all(&self) -> Vec<f32> { self.0.heights.clone() }
        /// one of its fields, before any water is made with it
        pub fn field(&mut self, k: usize, heights: &[f32]) {
            let n = heights.len();
            Rc::get_mut(&mut self.0).expect("the noise is in use").heights[k * n..(k + 1) * n].copy_from_slice(heights);
        }
    }

    /// one water's: the sea's, or the inland water's (no coast, no wash)
    #[wasm_bindgen]
    pub struct Sea {
        noise: Rc<waves::Noise>,
        waves: waves::Waves,
        coast: coast::Coast,
        chain: chain::Chain,
        blocks: blocks::Blocks,
        /// with the surf its meshes are drawn in pieces by how large they are seen (lod.rs); the grid's cell
        lod: Option<Box<lod::Lod>>,
        cell: f64,
        sent: Vec<u16>,
        ends: Vec<[f32; 4]>,
        near: Vec<[f32; 4]>,
        spans: Vec<[f64; 2]>,
        /// the surf, where there is any (Quality.surf)
        surf: Option<Box<swell::Surf>>,
        coast_t: f64,
        /// the strongest of the wind's waves, for the level at the eye (windsea.rs Crests)
        crests: Option<Box<windsea::Crests>>,
        /// whether the sea block is asked for, and the tide of the last frame (m), which it carries
        asked: bool,
        tide: f64,
        input: Vec<f64>,
        out: Vec<f64>,
        /// where the wash is worked out (`apart`): here with everything else; WAITS: another instance in a worker does it, and its water is
        /// taken over from there (`wash_in`); WORKS: this is that one, and does nothing but the wash
        part: usize,
        /// how far the table has slid along the shore since it was last laid afresh (m), and how often it was: the two instances' places along the
        /// shore are told by them
        slid: f64,
        fresh: f64,
    }
    const WHOLE: usize = 0;
    const WAITS: usize = 1;
    const WORKS: usize = 2;
    /// what goes over with the wash's texels (sea.ts HEAD): where its middle column stands, how far its table had slid and how often it was laid
    /// afresh, how many whole columns it moved this frame, how often its foam was laid
    pub const HEAD: usize = 8;

    #[wasm_bindgen]
    impl Sea {
        /// see `part`
        pub fn apart(&mut self, part: usize) { self.part = part; }
        /// what the wash is for `wash_in`, after a frame
        pub fn wash_out(&self) -> Vec<f64> {
            let c = &self.chain;
            let mut o = vec![c.z_base, self.slid, self.fresh, c.shift as f64, c.laid, c.ready as u32 as f64];
            o.resize(HEAD, 0.0);
            o
        }
        /// the other instance's wash: its texels lie at `wash_ptr` already, or are about to (true). False: it is of another stretch of the
        /// shore than the table is of by now, and is left
        pub fn wash_in(&mut self, z_base: f64, slid: f64, fresh: f64, shift: f64, laid: f64) -> bool {
            if fresh != self.fresh || !self.chain.ready { return false; }
            self.chain.z_base = z_base + self.slid - slid;
            self.chain.shift = shift as i32;
            self.chain.laid = laid;
            true
        }

        /// `n` cells a side of the grid, `cell` m each out to `linear` cells
        #[wasm_bindgen(constructor)]
        pub fn new(noise: &SeaNoise, n: usize, cell: f64, linear: f64) -> Sea {
            Sea { noise: noise.0.clone(), waves: waves::Waves::new(), coast: coast::Coast::new(None), chain: chain::Chain::new(), blocks: blocks::Blocks::new(n, cell, linear), lod: None, cell, sent: Vec::with_capacity(chain::NODES * chain::COLS * 4), ends: Vec::new(), near: Vec::new(), spans: Vec::new(), surf: None, crests: None,
                coast_t: 1.0, asked: false, tide: 0.0, input: vec![0.0; IN], out: vec![0.0; OUT], part: WHOLE, slid: 0.0, fresh: 0.0 }
        }
        /// the coast field (CoastGrid): its rows (4 numbers each), and room for its texels
        pub fn set_coast(&mut self, x0: f64, y1: f64, res: f64, w: usize, h: usize, rows: &[i32], texels: usize) {
            // (a row's offset is into the four channels; kept here a texel)
            let rows = rows.chunks_exact(4).map(|r| [r[0], r[1], r[2] / 4]).collect();
            self.coast = coast::Coast::new(Some(coast::Field { x0, y1, res, w: w as f64, h: h as f64, rows, dw: Vec::with_capacity(texels) }));
            self.coast.soft = self.surf.is_some();
        }
        /// some more of its texels, in order: 4 channels each, the first the distance, which alone is kept
        pub fn coast_texels(&mut self, data: &[f32]) { self.coast.add_texels(data); }
        /// the inland water's coarse grid: 0 where there is none
        pub fn set_cells(&mut self, look: &[u8], w: usize, h: usize, cell: f64, x0: f64, y1: f64) {
            self.blocks.cells = Some(blocks::Cells::new(look, w, h, cell, x0, y1));
        }
        /// the local frame moved: the table and the wash's columns are handed out in it
        pub fn origin(&mut self, x: f64, z: f64) {
            self.coast.origin = [x, z];
            if let Some(s) = &mut self.surf { s.origin = [x, z]; }
            self.coast.write();
            if self.chain.ready { self.chain.place_all(&self.coast); }
        }
        // ---- the surf
        /// how much of it there is (0: none, and nothing is kept for it)
        pub fn surf_on(&mut self, on: f64) {
            let soft = on > 0.0;
            if self.coast.soft != soft {
                self.coast.soft = soft;
                self.coast.ways();
                self.coast.write();
                if self.chain.ready { self.chain.place_all(&self.coast); }
            }
            if on <= 0.0 { self.surf = None; self.crests = None; self.coast.shift = 0.0; return; }
            self.crests.get_or_insert_with(|| Box::new(windsea::Crests::new()));
            let s = self.surf.get_or_insert_with(|| Box::new(swell::Surf::new()));
            s.on = on;
            s.origin = self.coast.origin;
        }
        /// the beaches' beds and what was drawn on them (src/render/water/beach.ts beachRow; bed.rs Beach::read)
        pub fn surf_beach(&mut self, row: &[f64]) { if let Some(s) = &mut self.surf { s.set_beach(bed::Beach::read(row)); } }
        /// the drawn bed near the camera (swell.rs own_bed)
        /// the waves as they are now, for what floats (swell.rs state)
        pub fn surf_state(&self) -> Vec<f64> { self.surf.as_ref().map_or(Vec::new(), |s| s.state().to_vec()) }
        pub fn surf_bed(&self) -> Vec<f64> { self.surf.as_ref().map_or(Vec::new(), |s| s.own_bed()) }
        /// what the frame hands the GPU: the tables as half floats, the waves, the map of places
        pub fn surf_tables(&self) -> *const u16 { self.surf.as_ref().map_or(std::ptr::null(), |s| s.halves.as_ptr()) }
        pub fn surf_waves(&self) -> *const f32 { self.surf.as_ref().map_or(std::ptr::null(), |s| s.waves.as_ptr() as *const f32) }
        pub fn surf_map(&self) -> *const u8 { self.surf.as_ref().map_or(std::ptr::null(), |s| s.map.as_ptr()) }
        /// samples off the shore, rows a table, tables, the map's cells a side
        pub fn surf_size() -> Vec<usize> { vec![surf::NS, surf::ROWS, swell::BLOCKS, shore::N] }

        /// makes the meshes by pieces (lod.rs) and gives all their index lists, once; and the lattice along the shore (metres along, cell's width)
        pub fn lod_indices(&mut self) -> Vec<u16> {
            let mut l = Box::new(lod::Lod::new(self.cell, ALONG));
            let index = std::mem::take(&mut l.index);
            self.lod = Some(l);
            index
        }
        pub fn lod_along(&self) -> Vec<f32> { self.lod.as_ref().map_or(Vec::new(), |l| l.along.concat()) }
        /// this frame's pieces (four numbers each) and draws (five each: indices, pieces, first index, 0, first piece)
        pub fn lod_pieces(&self) -> *const f32 { self.lod.as_ref().map_or(std::ptr::null(), |l| l.pieces.as_ptr() as *const f32) }
        pub fn lod_draws(&self) -> *const u32 { self.lod.as_ref().map_or(std::ptr::null(), |l| l.draws.as_ptr() as *const u32) }

        /// a row of blocks of the grid's index buffer
        pub fn indices(&self, row: usize) -> Vec<u32> { self.blocks.indices(row) }
        pub fn blocks_a_side() -> usize { blocks::BLOCKS }

        pub fn in_ptr(&self) -> *const f64 { self.input.as_ptr() }
        pub fn out_ptr(&self) -> *const f64 { self.out.as_ptr() }
        pub fn table_ptr(&self) -> *const f32 { self.coast.texels.as_ptr() }
        pub fn wash_ptr(&self) -> *const f32 { self.chain.texels.as_ptr() }
        /// and as the card gets it, made when asked for (chain.rs sent)
        pub fn wash_sent(&mut self) -> *const u16 { chain::sent(&self.chain.texels, &mut self.sent); self.sent.as_ptr() }
        /// how many times the wash's sheets of foam were laid (chain.rs)
        pub fn wash_laid(&self) -> f64 { self.chain.laid }
        pub fn runs_ptr(&self) -> *const u32 { self.blocks.runs.as_ptr() }
        /// asks for the sea block from the next frame on; its floats. (Made here only at the first asking, for whoever reads it before
        /// that frame: it was made again at every asking, over the frame's own and with the tide at 0, 23 Dec 2026)
        pub fn ask_block(&mut self, on: bool) -> usize {
            if on && !self.asked { self.chain.write_block(&self.coast, self.tide); }
            self.asked = on;
            chain::BLOCK
        }
        pub fn block_size() -> usize { chain::BLOCK }
        pub fn block_ptr(&self) -> *const f32 { self.chain.block.as_ptr() }

        /// one frame. In: seconds, seconds the waves move, the level's share, the water's depth, the camera (3), the local
        /// frame's origin (2), how near the shore the film is drawn from and how far along it, the grid's cell, the
        /// water's level at the camera (NaN: none there), layers, the least and most height, world to clip (16), the
        /// noise's copies (20), the layers (6 each). Out: sea.ts OUT.
        pub fn frame(&mut self) {
            let i = &self.input[..IN];
            let (dt, wave_dt, lp, depth) = (i[0], i[1], i[2], i[3]);
            let (px, py, pz, ox, oz) = (i[4], i[5], i[6], i[7], i[8]);
            let (range, radius, cell, level) = (i[9], i[10], i[11], i[12]);
            let (ex, ez) = (px - ox, pz - oz);
            self.waves.set(&i[COPIES..LAYERS], &i[LAYERS..], i[13] as usize);
            // the table follows the camera along the shore
            self.coast_t += dt;
            if self.coast_t > FOLLOW_EVERY {
                self.coast_t = 0.0;
                match self.coast.follow(px, pz) {
                    coast::Moved::No => {}
                    coast::Moved::Slid(m) => { self.chain.z_base += m; self.slid += m; }
                    coast::Moved::Reset => { self.chain.z_base = 0.0; self.chain.key = None; self.slid = 0.0; self.fresh += 1.0; }
                }
            }
            let o = &mut self.out[..OUT];
            // the surf's waves, and the tide: the still waterline, and with it the table and the wash, stands further up the
            // beach or down it
            let (tide, off, calm) = (i[SURF], i[SURF + 1], i[SURF + 2]);
            self.tide = tide;
            if let Some(s) = &mut self.surf {
                s.tide = tide;
                s.step(wave_dt, px, -pz);
                self.chain.run = s.swell.run;
                if (s.up() - self.coast.shift).abs() > 0.004 {
                    self.coast.shift = s.up();
                    self.coast.write();
                    if self.chain.ready { self.chain.place_all(&self.coast); }
                }
                o[12] = if s.dirty == swell::BLOCKS { -1.0 } else { s.dirty as f64 };
                s.dirty = swell::BLOCKS;
                o[13] = s.map_dirty as u32 as f64;
                s.map_dirty = false;
                o[14] = s.mid[0];
                o[15] = s.mid[1];
                let (first, count) = s.strips(SHEET_OUT);
                o[16] = first as f64;
                o[17] = count as f64;
                o[18] = s.ease;
                o[19] = s.swell.pace();
                // (the water looks: whether there are any, and the one an eye under water, or nearly, is in)
                o[20] = !s.beach.looks.is_empty() as u32 as f64;
                let look = if o[20] > 0.0 && py < 1.5 { s.beach.look_in(px, -pz) } else { [0.0; 5] };
                o[21..26].copy_from_slice(&look);
                o[37] = s.own[0] as u32 as f64;
            }
            // the film: along the traced coast near the camera, if the camera is near enough to see it
            // (and the surf's own mesh round the same place, and either as far as no other shore is about: coast.rs clear)
            let (mut film, mut sheet) = (0.0, 0.0);
            if self.coast.traced() {
                let t = self.coast.nearest_arc(ex, ez);
                let c = self.coast.sample(t);
                let far = [c[0] as f64 - ex, py, c[1] as f64 - ez];
                if far[0] * far[0] + far[1] * far[1] + far[2] * far[2] < range * range && range > 0.0 {
                    film = radius;
                    if self.surf.is_some() {
                        let room = self.coast.clear(t, radius, SHEET_OUT, dt);
                        film = room[0].max(FILM_LEAST);
                        sheet = if room[1] > SHEET_LEAST { room[1] } else { 0.0 };
                    }
                    o[1] = c[0] as f64;
                    o[2] = c[1] as f64;
                    o[3] = self.coast.range[0].max(t - film - 30.0);
                    o[4] = self.coast.range[1].min(t + film + 30.0);
                }
                // (it rests while no film is drawn; its first step sets it up)
                // (worked out in a worker, and taken over from there: here it only stands still until the first of it comes)
                if self.part == WAITS {
                    if self.chain.key != Some(depth) { self.chain.update(0.0, lp, depth, &self.coast, &self.noise, &self.waves, self.surf.as_deref(), t); if self.asked { self.chain.write_block(&self.coast, tide); } }
                    self.chain.follow(t);
                }
                else if film > 0.0 || !self.chain.ready { self.chain.update(wave_dt, lp, depth, &self.coast, &self.noise, &self.waves, self.surf.as_deref(), t); }
                else { self.chain.shift = 0; }
                if self.asked && self.part != WAITS { self.chain.write_block(&self.coast, tide); }
            }
            if self.part == WORKS { self.coast.dirty = false; o[0] = film; return; }
            o[0] = film;
            o[36] = sheet;
            o[5] = self.chain.t_cam_snap;
            o[6] = self.chain.z_base;
            o[7] = self.chain.shift as f64;
            // which side of the surface the camera is on, m under it
            o[8] = if level.is_nan() { -1e9 } else {
                // (the shares each kind of wave has there: ocean.wgsl vs_grid)
                let (chop, h) = match &self.surf {
                    None => (1.0, 0.0),
                    Some(s) => {
                        let still = 1.0 - s.stilled(px, -pz) as f64;
                        let wind = <[f64; 6]>::try_from(&i[WIND..WIND + 6]).unwrap();
                        let short = self.crests.as_ref().filter(|_| wind[3] > 0.0 && py - level < NEAR).map_or(0.0, |c| c.height(&wind, px, pz) * (1.0 - 0.85 * calm) * still);
                        let (chop, up) = if off.is_finite() { (s.chop(off), s.height(px, -pz, off, calm).0) } else { (1.0, 0.0) };
                        (chop * (1.0 - calm) * still, tide + up + short)
                    }
                };
                self.waves.height(&self.noise, ex, ez) * chop + h - (py - level)
            };
            // (the vertex shader's snap of the grid's middle, in world coordinates)
            let snap = |e: f64| (e / cell + 0.5).floor() * cell;
            if let Some(l) = &mut self.lod {
                let (view, own) = (lod::planes(&i[MATRIX..COPIES]), [ox, oz]);
                let s = lod::Sight { x: ex, h: (py - tide).abs(), z: ez, px: i[SEEN], want: i[SEEN + 1], plain: i[PLAIN] };
                let boats = lod::Boats::new([ex + ox, i[5], ez + oz], &i[BOATS..BOATS + 32], &i[WAKES..WAKES + 64]);
                l.begin();
                if let (true, Some(surf)) = (film > 0.0, self.surf.as_deref()) {
                    // (the shore, four places a piece, where it is real coast: ocean.wgsl vs)
                    self.ends.clear();
                    let t = self.chain.t_cam_snap;
                    self.ends.extend(l.along.iter().step_by(lod::CHUNK / 4).map(|p| self.coast.sample(t + p[0] as f64)));
                    surf.spans(o[16] as usize, o[17] as usize, SHEET_OUT, &mut self.spans);
                    if sheet > 0.0 { l.shore(&s, &view, own, &self.ends, &self.spans, i[14], i[15], false, &boats, |_, _| 0); }
                }
                // (what lies under those two is not drawn: where they are, and there is a strip at all)
                self.near.clear();
                if sheet > 0.0 && o[17] > 0.0 && i[SURF + 3] > 0.5 {
                    let t = self.chain.t_cam_snap;
                    // (as far as the coast goes: past its ends the line only runs on, over open water)
                    let [a, b] = [self.coast.range[0], self.coast.range[1]];
                    self.near.extend((-24..=24).map(|k| t + k as f64 * 8.0).filter(|t| (a..=b).contains(t)).map(|t| self.coast.sample(t)));
                }
                let cover = lod::Cover { at: [o[1], o[2]], r: sheet, out: SHEET_OUT - 3.0 - self.coast.shift.abs(), shore: &self.near };
                o[9] = l.open(&s, &view, own, i[14], i[15], Some(&cover).filter(|c| !c.shore.is_empty()), &boats) as f64;
                if film > 0.0 {
                    l.shore(&s, &view, own, &self.ends, &[WASHED], i[14], i[15], true, &boats, |along, every| self.chain.dry(&self.coast, along, every));
                }
                l.end();
                o[10] = 0.0;
                o[32..36].copy_from_slice(&hull::seen(&i[BOATS..BOATS + 32], &i[MATRIX..COPIES]));
                for k in 0..4 { o[26 + k] = l.counts[k] as f64; }
                o[30] = l.pieces.len() as f64;
                o[31] = l.triangles as f64;
            } else {
                o[9] = self.blocks.cull(&i[MATRIX..COPIES], snap(ex) + ox, snap(ez) + oz, i[14], i[15]) as f64;
                o[10] = self.blocks.runs.len() as f64;
            }
            o[11] = self.coast.dirty as u32 as f64;
            self.coast.dirty = false;
        }

        /// the waves' height at world (x, z), as of the last frame
        pub fn height(&self, x: f64, z: f64) -> f64 { self.waves.height(&self.noise, x - self.coast.origin[0], z - self.coast.origin[1]) }

        /// the drawn water's level at world (x, z), m over the mean sea, as of the last frame: the sum a floater rides on (buoy.rs
        /// step) at one point, for what is thrown up off the water. `off`: how far off the shore that is (m, NaN: not known);
        /// `calm`: the share of the waves sheltered water lacks. In the wash the sea block has it, not this
        pub fn level(&self, x: f64, z: f64, off: f64, calm: f64) -> f64 {
            let own = self.height(x, z) * (1.0 - calm);
            let Some(s) = self.surf.as_deref() else { return own };
            let own = own * (1.0 - s.stilled(x, -z) as f64);
            if off.is_finite() { own * s.chop(off) + s.height(x, -z, off, calm).0 + s.tide } else { own + s.tide }
        }
    }

    /// the signed distance to the shore over the coast grid, out to sea too, as half floats (the water worker's:
    /// shore.rs field)
    #[wasm_bindgen]
    pub fn shore_field(rows: &[i32], data: &[f32], w: usize, h: usize, res: f32) -> Vec<u16> {
        shore::field(rows, data, w, h, res).into_iter().map(swell::half).collect()
    }

    /// the beaches' shelf laid into a heightmap (shore.rs shelf). `z`: its numbers; `at`: its corner (west, north), spacing, and
    /// metres as `off` + n x `step`. `field`: the distance to the waterline in half floats (shore_field), `fat`: its cells a row,
    /// corner, spacing; `calm`: how sheltered the water is, half floats too, on a grid of its own (`cat`; empty:
    /// none). Gives the numbers back
    #[wasm_bindgen]
    #[allow(clippy::too_many_arguments)]
    pub fn shore_shelf(mut z: Vec<u16>, w: usize, at: &[f64], field: &[u16], fat: &[f64], calm: &[u16], cat: &[f64], row: &[f64]) -> Vec<u16> {
        let whole = |v: &[u16]| v.iter().map(|h| swell::unhalf(*h)).collect::<Vec<f32>>();
        let (f, c) = (whole(field), whole(calm));
        let grid = |d: &'_ [f32], a: &[f64]| (a[0] as usize, d.len() / (a[0] as usize).max(1), a[1], a[2], a[3]);
        let (fw, fh, fx, fy, fr) = grid(&f, fat);
        let g = shore::Grid { data: &f, w: fw, h: fh, x0: fx, y1: fy, res: fr };
        let still = (!c.is_empty()).then(|| { let (w, h, x, y, r) = grid(&c, cat); shore::Grid { data: &c, w, h, x0: x, y1: y, res: r } });
        shore::shelf(&mut z, w, at[0], at[1], at[2], at[3], at[4], &g, still.as_ref(), &bed::Beach::read(row));
        z
    }

    /// the sea near the shore on a coarse grid, for a sheet that has no field of its own (src/render/water/plainSurf.ts; shore.rs
    /// near): depth and distance, a byte each. Arguments as shore_shelf's
    #[wasm_bindgen]
    pub fn shore_near(z: &[u16], w: usize, at: &[f64], field: &[u16], fat: &[f64]) -> Vec<u8> {
        let f: Vec<f32> = field.iter().map(|h| swell::unhalf(*h)).collect();
        let fw = fat[0] as usize;
        shore::near(z, w, at[0], at[1], at[2], at[3], at[4], &shore::Grid { data: &f, w: fw, h: f.len() / fw, x0: fat[1], y1: fat[2], res: fat[3] })
    }

    /// the surf by itself, for the plain sheet of Low and Medium (src/render/water/plainSurf.ts)
    #[wasm_bindgen]
    pub struct PlainSurf(Box<swell::Surf>, Option<Box<plain::Film>>);
    #[wasm_bindgen]
    impl PlainSurf {
        #[wasm_bindgen(constructor)]
        #[allow(clippy::new_without_default)]
        pub fn new() -> PlainSurf { let mut s = Box::new(swell::Surf::new()); s.on = 1.0; PlainSurf(s, None) }
        pub fn bed(&self) -> Vec<f64> { self.0.own_bed() }
        /// how much of its surf there is (swell.rs ease), and the seconds between its waves as they come (surf.rs pace)
        pub fn ease(&self) -> f64 { self.0.ease }
        pub fn period(&self) -> f64 { self.0.swell.pace() }
        pub fn beach(&mut self, row: &[f64]) { self.0.set_beach(bed::Beach::read(row)); }
        /// the waves as they are now, for what is in the water (swell.rs state)
        pub fn state(&self) -> Vec<f64> { self.0.state().to_vec() }
        /// a window for the same (wasm/accra-phys water/sea.rs), `n` a side on the coast field's own texels from (`i`, `j`): how far each is from the
        /// waterline, half floats, less than 0 at sea; past the field's reach by the coarse map (shore.rs near; `near`: rows of `w` places of two
        /// bytes, the first at (nx, nz) world, `res` m each), as the sheet's shader has it, and 1000 inland. Once the coast is here (`set_coast`)
        pub fn shore_window(&self, i: usize, j: usize, n: usize, near: &[u8], w: usize, nx: f64, nz: f64, res: f64) -> Vec<u16> {
            let Some(f) = self.1.as_ref().and_then(|f| f.coast.field()) else { return Vec::new() };
            (0..n * n).map(|k| {
                let (x, z) = (f.x0 + ((i + k % n) as f64 + 0.5) * f.res, -f.y1 + ((j + k / n) as f64 + 0.5) * f.res);
                let d = f.at(x, z);
                if !d.is_nan() { return swell::half(d as f32); }
                let (a, b) = (((x - nx) / res).max(0.0) as usize, ((z - nz) / res).max(0.0) as usize);
                let v = if a < w { near.get((b * w + a) * 2 + 1).copied().unwrap_or(0) } else { 0 };
                swell::half(if v == 0 { 1000.0 } else { -(v as f32 / 255.0 * 512.0 + 2.0) })
            }).collect()
        }
        /// a frame at (x east, y north). 1: the tables changed, 2: the map did
        pub fn step(&mut self, dt: f64, x: f64, y: f64, tide: f64) -> u32 {
            let s = &mut self.0;
            s.tide = tide;
            s.step(dt, x, y);
            let out = (s.dirty != swell::BLOCKS) as u32 | (s.map_dirty as u32) << 1;
            s.dirty = swell::BLOCKS;
            s.map_dirty = false;
            out
        }
        pub fn tables(&self) -> *const u16 { self.0.halves.as_ptr() }
        pub fn map(&self) -> *const u8 { self.0.map.as_ptr() }
        pub fn waves(&self) -> *const f32 { self.0.waves.as_ptr() as *const f32 }
        /// whether there are water looks: two maps more after the first, a side x a side x 4 bytes each
        pub fn looks(&self) -> bool { !self.0.beach.looks.is_empty() }
        pub fn mid_x(&self) -> f64 { self.0.mid[0] }
        pub fn mid_y(&self) -> f64 { self.0.mid[1] }
        pub fn size() -> Vec<usize> { vec![surf::NS, surf::ROWS, swell::BLOCKS, shore::N] }
        pub fn ripples(n: usize) -> Vec<u8> { crate::plainwind::tile(n) }
        /// the sea block of its wash (plain.rs), once the coast field is here (as Sea::set_coast and coast_texels); `film`: its
        /// length, for a camera at (x east, z south); its place in memory
        pub fn set_coast(&mut self, x0: f64, y1: f64, res: f64, w: usize, h: usize, rows: &[i32], texels: usize) {
            let rows = rows.chunks_exact(4).map(|r| [r[0], r[1], r[2] / 4]).collect();
            self.1 = Some(Box::new(plain::Film::new(coast::Coast::new(Some(coast::Field { x0, y1, res, w: w as f64, h: h as f64, rows, dw: Vec::with_capacity(texels) })))));
        }
        pub fn coast_texels(&mut self, data: &[f32]) { if let Some(f) = &mut self.1 { f.coast.add_texels(data); } }
        pub fn film(&mut self, x: f64, z: f64) -> usize { match &mut self.1 { Some(f) => { f.make(&self.0, x, z); plain::BLOCK } None => 0 } }
        pub fn film_ptr(&self) -> *const f32 { self.1.as_ref().map_or(std::ptr::null(), |f| f.block.as_ptr()) }
    }

    /// the boats the sea is kept out of (hull.rs)
    #[wasm_bindgen]
    pub struct HullBlock(hull::Hulls);
    #[wasm_bindgen]
    impl HullBlock {
        #[wasm_bindgen(constructor)]
        #[allow(clippy::new_without_default)]
        pub fn new() -> HullBlock { HullBlock(hull::Hulls::new()) }
        pub fn set(&mut self, rows: &[f32]) { self.0.set(rows); }
        pub fn ride(&mut self, first: usize, at: &[f32], rate: &[f32]) { self.0.ride(first, at, rate); }
        pub fn place(&mut self, boat: usize, m: &[f32], share: f32, open: bool) { self.0.place(boat, m, share, open); }
        /// the boats under way, from boat `first` on, where their runs have them now
        pub fn follow(&mut self, first: usize, runs: &BoatRuns) { self.0.follow(first, &runs.0.place); }
        /// another hull for one of them, and how many of the last stand by their matrices alone: the player's (driven.rs)
        pub fn shape(&mut self, boat: usize, hull: &[f32]) { self.0.shape(boat, hull); }
        pub fn stand(&mut self, n: usize) { self.0.stand(n); }
        pub fn frame(&mut self, x: f64, z: f64, t: f64, riding: bool, lift: f64, most: usize) -> usize { self.0.frame(x, z, t, riding, lift, most) }
        pub fn ptr(&self) -> *const f32 { self.0.block.as_ptr() }
        /// its length, a hull's length in it, and a boat's in `set`
        pub fn sizes() -> Vec<usize> { vec![hull::HEADER + hull::MOST * hull::HULL, hull::HULL, hull::ROW] }
    }

    /// what floats, in the place worker (src/gen/place/buoy.ts)
    #[wasm_bindgen]
    pub struct Buoys(buoy::Buoys);
    #[wasm_bindgen]
    impl Buoys {
        #[wasm_bindgen(constructor)]
        pub fn new(size: usize) -> Buoys { Buoys(buoy::Buoys::new(size)) }
        /// one of the noise's fields
        pub fn noise(&mut self, k: usize, heights: &[f32]) { let n = heights.len(); self.0.noise.heights[k * n..(k + 1) * n].copy_from_slice(heights); }
        pub fn floaters(&mut self, hulls: &[f32]) { self.0.floaters(hulls); }
        pub fn calm(&mut self, calm: &[f32]) { self.0.calm = calm.to_vec(); }
        /// the surf: the beaches (bed.rs Beach::read), each floater's place off the shore (3: m, and the way out, x and z), and
        /// the page's waves now (Sea::surf_state)
        pub fn beach(&mut self, row: &[f64]) { self.0.beach(bed::Beach::read(row)); }
        pub fn off(&mut self, off: &[f32]) { self.0.off = off.to_vec(); }
        pub fn surf(&mut self, state: &[f64]) { if let Some(s) = &mut self.0.surf { if state.len() == 8 { s.follow(state); } else { s.on = 0.0; } } }
        /// a water's waves now: the sea's (0) or the inland water's (1); no layers and no copies: that water is not there
        pub fn waves(&mut self, kind: usize, ox: f64, oz: f64, copies: &[f32], layers: &[f32]) {
            self.0.waves[kind] = if copies.is_empty() { None } else {
                let mut w = waves::Waves::new();
                let (mut c, mut l) = ([0.0; waves::COPIES * 4], [0.0; waves::MAX_LAYERS * waves::LAYER]);
                for (a, b) in c.iter_mut().zip(copies) { *a = *b as f64; }
                for (a, b) in l.iter_mut().zip(layers) { *a = *b as f64; }
                w.set(&c, &l, layers.len() / waves::LAYER);
                Some((ox, oz, w))
            };
        }
        /// the wind's waves as the page drew them last (src/render/gpuocean/windsea.ts `now`): cos and sin of the first sheet's turn, one
        /// over its side, how steep, how long against their own lengths, the clock; none: there are none
        pub fn wind(&mut self, now: &[f64]) {
            if let Ok(now) = <[f64; 6]>::try_from(now) { self.0.wind.get_or_insert_with(|| Box::new(windsea::Heights::new())).set(now); } else { self.0.wind = None; }
        }
        /// the boats under way (run.rs), and the water along their runs (buoy.rs WATER a mark); they come after those handed to `floaters`
        pub fn under_way(&mut self, row: &[f64], water: &[f32]) -> usize { self.0.under_way(row, water); self.0.runs.boats.len() }
        /// `t`: the page's clock, `run`: the boats' own
        pub fn step(&mut self, t: f64, run: f64) { self.0.step(t, run); }
        pub fn at_ptr(&self) -> *const f32 { self.0.at.as_ptr() }
        pub fn rate_ptr(&self) -> *const f32 { self.0.rate.as_ptr() }
        /// with the wind's waves: the water against each one's waterline, 4 a floater
        pub fn wave_ptr(&self) -> *const f32 { self.0.wave.as_ptr() }
    }

    /// the boats as models (craft.rs), made in the place worker (src/render/craft.ts), and one of them at one level
    #[wasm_bindgen]
    pub struct CraftPack(craft::Pack);
    #[wasm_bindgen]
    impl CraftPack {
        /// `pack`: public/textures/craft.bin (empty: the canoes go without their motors, and there are no jet skis)
        #[wasm_bindgen(constructor)]
        pub fn new(pack: &[u8]) -> CraftPack { CraftPack(craft::Pack::read(pack)) }
        pub fn make(&self, kind: u32, design: usize, level: usize, up: bool, flags: bool) -> Option<CraftMesh> { craft::make(&self.0, kind, design, level, up, flags).map(CraftMesh) }
        /// her inside as a volume the sea is kept out of (craft.rs hull; empty: none)
        pub fn hull(&self, kind: u32) -> Vec<f32> { craft::hull(&self.0, kind).unwrap_or_default() }
        /// from how far off (m) her middle and her far model are drawn
        pub fn far(kind: u32) -> Vec<f32> { craft::far(kind).to_vec() }
        /// a canoe's flags: x, y, the pole's height, the flag's length and height of each (craft.rs)
        pub fn flags(kind: u32) -> Vec<f32> { craft::flags(kind) }
    }
    /// the canoes' designs, for the one model that is all of them (craft.rs paints: nine fours a size)
    #[wasm_bindgen(js_name = craftPaints)]
    pub fn craft_paints() -> Vec<f32> { craft::paints() }
    /// what a craft is in numbers, for the page (craft_table.rs; src/render/craft.ts CraftData): her length, her beam, how high the still water
    /// stands against her with nobody aboard and with her usual crew, whether she takes water in over her sides, her rail (0: her sections are
    /// round), the point she is steered about (her model's x, y, z) and how far it turns; empty: a wreck, or no craft
    #[wasm_bindgen(js_name = craftNumbers)]
    pub fn craft_numbers(kind: u32) -> Vec<f32> {
        craft::kind(kind).map_or(vec![], |k| {
            let p = k.drive.map_or([0.0; 3], |d| craft::model(d.pivot));
            vec![k.long, k.beam, k.moored(), k.water, k.open as u32 as f32, k.rail, p[0], p[1], p[2], k.drive.map_or(0.0, |d| d.turns)]
        })
    }
    /// how a craft lies on the ground (craft_table.rs lies): turned up towards her stern, towards her left (rad), her origin's height
    #[wasm_bindgen(js_name = craftLies)]
    pub fn craft_lies(kind: u32, long: f32, beam: f32, foot: f32, ground: &[f32]) -> Vec<f32> { crate::craft_table::lies(kind, long, beam, foot, ground).to_vec() }
    /// her hull at `n` places from her bow to her stern: half her width, her keel, her side's top (m), each
    #[wasm_bindgen(js_name = craftStations)]
    pub fn craft_stations(kind: u32, n: usize) -> Vec<f32> {
        craft::kind(kind).map_or(vec![], |k| (0..n).flat_map(|i| { let s = k.section(k.long * (0.5 - i as f32 / (n - 1) as f32)); [s.half, s.keel, s.side] }).collect())
    }
    #[wasm_bindgen]
    extern "C" {
        /// the ground under a beach that is laid out (src/gen/place/aquatic.ts)
        pub type Beach;
        #[wasm_bindgen(method)]
        fn high(this: &Beach, x: f64, y: f64) -> f64;
        #[wasm_bindgen(method)]
        fn water(this: &Beach, x: f64, y: f64) -> bool;
    }
    /// what lies on a fishing beach and off it (fleet.rs): `ask` how many drawn up, afloat, wooden boats, smokers, umbrellas, which canoes, the
    /// seed; rows of eight numbers
    #[wasm_bindgen(js_name = beachFleet)]
    pub fn beach_fleet(ring: &[f64], ask: &[u32], on: &Beach) -> Vec<f64> {
        let ring: Vec<[f64; 2]> = ring.chunks_exact(2).map(|p| [p[0], p[1]]).collect();
        let n = |k: usize| ask.get(k).copied().unwrap_or(0);
        let ask = crate::fleet::Ask { beached: n(0) as usize, afloat: n(1) as usize, boats: n(2) as usize, smokers: n(3) as usize, umbrellas: n(4) as usize, fleet: n(5), seed: n(6) };
        crate::fleet::lay(&ring, ask, |x, y| on.high(x, y), |x, y| on.water(x, y))
    }
    /// an open hull as something that takes on water (craft_table.rs floods); empty: nothing that fills
    #[wasm_bindgen(js_name = craftFloods)]
    pub fn craft_floods(kind: u32, load: f32, stations: usize) -> Vec<f32> { crate::craft_table::floods(kind, load, stations).unwrap_or_default() }
    /// a place of the fishing rod's once it is bent (craft_table.rs rod_at)
    #[wasm_bindgen(js_name = rodAt)]
    pub fn rod_at(x: f32, y: f32, z: f32, up: f32, aside: f32) -> Vec<f32> { craft::rod_at([x, y, z], [up, aside]).to_vec() }
    /// a frame's worth of a rod in the hand: `io` holds its x, y and z in the world (9) and is given the line's places (ROD_LINE of 3: craft_table.rs
    /// rod_line) from the rod's origin, whose end is at ex, ey, ez from there; the eye `far` off: the level of detail to draw, `was` the one drawn
    #[wasm_bindgen(js_name = rodLine)]
    pub fn rod_line(io: &mut [f32], up: f32, aside: f32, ex: f32, ey: f32, ez: f32, slack: f32, far: f32, was: u32) -> u32 {
        if io.len() < craft::ROD_LINE * 3 { return was; }
        let turned = std::array::from_fn(|k| [io[k * 3], io[k * 3 + 1], io[k * 3 + 2]]);
        craft::rod_line(turned, [up, aside], [ex, ey, ez], slack, io);
        // (a tenth further to go leaner than to come back)
        craft::far(craft::ROD).iter().enumerate().filter(|(l, d)| far > **d * if (*l as u32) < was { 0.9 } else { 1.0 }).count() as u32
    }
    /// how far a pull of so many newtons at its tip, as the rod lies, bends it up and aside (m)
    #[wasm_bindgen(js_name = rodBend)]
    pub fn rod_bend(x: f32, y: f32, z: f32) -> Vec<f32> { craft::rod_bend([x, y, z]).to_vec() }
    #[wasm_bindgen]
    pub struct CraftMesh(craft::Mesh);
    #[wasm_bindgen]
    impl CraftMesh {
        pub fn places(&self) -> Vec<f32> { self.0.at.clone() }
        pub fn normals(&self) -> Vec<f32> { self.0.normal.clone() }
        pub fn colours(&self) -> Vec<u8> { self.0.colour.clone() }
        pub fn uvs(&self) -> Vec<f32> { self.0.uv.clone() }
        pub fn kit(&self) -> Vec<u8> { self.0.kit.clone() }
        pub fn indices(&self) -> Vec<u16> { self.0.index.clone() }
        /// what of it turns when it is steered: where in its indices that begins, how many (0: nothing)
        pub fn steers(&self) -> Vec<u32> { self.0.steers.to_vec() }
        /// what of it is taken out of her (a boat's rod): where in its indices that begins, how many, to the last (0: nothing)
        pub fn lent(&self) -> Vec<u32> { self.0.lent.to_vec() }
        /// least x, y, z, most x, y, z
        pub fn bounds(&self) -> Vec<f32> { [self.0.lo, self.0.hi].concat() }
    }

    /// one of the rocks of the sea bed in the making (reefrock.rs), for src/render/seaLife/models.ts in the place worker: 0 the loose rock,
    /// 1 the outcrop, 2 the ledge, 3 the pile of boulders
    #[wasm_bindgen]
    pub struct ReefRock(crate::reefrock::Rock);
    #[wasm_bindgen]
    impl ReefRock {
        #[wasm_bindgen(constructor)]
        pub fn new(kind: usize) -> ReefRock { ReefRock(crate::reefrock::Rock::new(kind)) }
        /// a step more, of about `work` places of its shape felt; whether there is more to do
        pub fn step(&mut self, work: usize) -> bool { self.0.step(work) }
        /// a level's numbers when it is made (0 near, 1 middle, 2 far): models.ts SeaMesh
        pub fn places(&self, level: usize) -> Vec<f32> { self.0.levels[level].pos.clone() }
        pub fn normals(&self, level: usize) -> Vec<i8> { self.0.levels[level].nrm.clone() }
        pub fn colours(&self, level: usize) -> Vec<u8> { self.0.levels[level].col.clone() }
        pub fn ext(&self, level: usize) -> Vec<u8> { self.0.levels[level].ext.clone() }
        pub fn indices(&self, level: usize) -> Vec<u16> { self.0.levels[level].idx.clone() }
        pub fn top(&self, level: usize) -> f32 { self.0.levels[level].top }
        /// how high its near level is over a grid, for the plants that stand on it (models.ts TopField)
        pub fn tops(&self) -> Vec<f32> { crate::reefrock::tops(&self.0.levels[0]) }
    }

    /// which of its models each placement is drawn with (levels.rs; src/render/placedAssets.ts)
    #[wasm_bindgen]
    pub struct Levels(levels::Levels);
    #[wasm_bindgen]
    impl Levels {
        #[wasm_bindgen(constructor)]
        #[allow(clippy::new_without_default)]
        pub fn new() -> Levels { Levels(levels::Levels::default()) }
        /// a batch: its placements' matrices, their colours, their waterlines (none: they do not float), whether the water stands against
        /// their sides (Quality.surf 2 and up), and from how far off (m) its middle and far models are drawn; which batch it is
        pub fn add(&mut self, m: &[f32], c: &[f32], wl: &[f32], waved: bool, far: &[f32]) -> usize {
            let n = m.len() / 16;
            let none = |k: usize, on: bool| vec![0.0; if on { n * k } else { 0 }];
            let afloat = !wl.is_empty();
            self.0.add([m, c, wl, &none(4, afloat), &none(3, afloat), &none(4, afloat && waved)], far)
        }
        /// how many batches are laid out another way with the eye there; and which
        pub fn pick(&mut self, x: f32, y: f32, z: f32, times: f32) -> usize { self.0.pick([x, y, z], times) }
        pub fn changed(&self, i: usize) -> usize { self.0.changed[i] as usize }
        pub fn count(&self, batch: usize, level: usize) -> usize { self.0.list[batch].counts[level] as usize }
        /// where a level's stream of a batch lies (null: it has none), room for all the batch's placements; how many numbers each of the
        /// streams has an instance: `streams`
        pub fn ptr(&self, batch: usize, level: usize, stream: usize) -> *const f32 {
            let o = &self.0.list[batch].out[stream];
            if o.is_empty() { std::ptr::null() } else { o[level * o.len() / craft::LEVELS..].as_ptr() }
        }
        pub fn streams() -> Vec<usize> { levels::STREAMS.to_vec() }
        pub fn whose(&self, batch: usize, level: usize, i: usize) -> usize { self.0.list[batch].whose(level, i) }
        pub fn put(&mut self, batch: usize, k: usize, m: &[f32]) { self.0.list[batch].put(k, m); }
        pub fn ride(&mut self, batch: usize, a: &[f32], v: &[f32], w: &[f32]) { self.0.list[batch].ride([a, v, w]); }
        /// boats under way, `first` the first of them among the runs': where they are now, a frame; whether another model is drawn for one
        pub fn go(&mut self, batch: usize, runs: &BoatRuns, first: usize, x: f32, y: f32, z: f32, times: f32) -> bool {
            let (b, place) = (&mut self.0.list[batch], &runs.0.place);
            match place.get(first * 16..(first + b.len()) * 16) { Some(m) => b.go(m, [x, y, z], times), None => false }
        }
    }

    /// the boats under way, on the page (src/render/water/boatRuns.ts)
    #[wasm_bindgen]
    pub struct BoatRuns(run::Runs, spray::Spray, Box<crate::driven::Driven>);
    #[wasm_bindgen]
    impl BoatRuns {
        #[wasm_bindgen(constructor)]
        #[allow(clippy::new_without_default)]
        pub fn new() -> BoatRuns { BoatRuns(run::Runs::default(), spray::Spray::default(), Box::default()) }
        /// all the runs there are (run.rs Runs::set), and how deep the canoes and the jet skis sit; how many go
        pub fn set(&mut self, row: &[f64], canoe: f32, ski: f32) -> usize { self.0.draft = [canoe, ski]; self.0.set(row); self.0.own[1] }
        /// the places along them the page says the water of: x, z each
        pub fn along(&self) -> Vec<f32> { self.0.along() }
        /// where each painting's boats begin, and the end of the last
        pub fn paintings(&self) -> Vec<u32> { self.0.of.to_vec() }
        /// the boats at `t` (the runs' clock), and the wakes of the nearest to (x, z): how many
        pub fn frame(&mut self, t: f64, x: f64, z: f64, reach: f64, most: usize) -> usize { self.0.frame(t, x, z, reach, most) }
        /// where the first boat of the last run is: x, z, the way she goes (x, z), how fast (the one the test page sends past)
        pub fn last(&self, t: f64) -> Vec<f64> { self.0.last(t).map_or(Vec::new(), |a| vec![a.x, a.z, a.ex, a.ez, a.speed]) }
        pub fn place_ptr(&self) -> *const f32 { self.0.place.as_ptr() }
        pub fn round_ptr(&self) -> *const f32 { self.0.round.as_ptr() }
        pub fn trail_ptr(&self) -> *const f32 { self.0.trail.as_ptr() }
        pub fn tiles_ptr(&self) -> *const f64 { self.0.tiles.as_ptr() }
        /// what of the water each wake lies on: 16 a wake (run.rs BOXES)
        pub fn boxes_ptr(&self) -> *const f64 { self.0.boxes.as_ptr() }
        /// how the boats ride (the place worker's answer: 4 a boat, and 4 more of the water on their sides), for what they throw up
        pub fn rides(&mut self, at: &[f32], wave: &[f32]) { self.1.rides(at, wave); }
        /// the water they throw up to `t` (spray.rs), measured from (ox, oz), seen from (x, z): how many groups of drops
        #[allow(clippy::too_many_arguments)]
        pub fn spray(&mut self, t: f64, ox: f64, oz: f64, x: f64, z: f64, flat: f32, room: usize) -> usize { self.1.tell(&self.0, t, [ox, oz], [x, z], flat, room) }
        pub fn spray_ptr(&self) -> *const f32 { self.1.out.as_ptr() }
        /// the player's boats (driven.rs), beside the runs: how many there may be, the numbers told of one (twice: before and now) and given back of one
        pub fn driven_sizes() -> Vec<usize> { vec![crate::driven::SLOTS, crate::driven::REC, crate::driven::OUT] }
        /// the `i`th is a craft of kind `kind` now; under 0: nobody's
        pub fn takes(&mut self, i: usize, kind: i32) -> bool { self.0.takes(i, u32::try_from(kind).ok()) }
        pub fn driven_in(&mut self) -> *mut f32 { self.2.rec.as_mut_ptr() }
        pub fn driven_out(&self) -> *const f32 { self.2.out.as_ptr() }
        /// she is as the physics has her (`driven_in` written): whether it had her before, how far from then to now, how long that is (s), where
        /// either counts its places from (east, north), the boats' clock, the eye, how many times as far her leaner levels are drawn
        #[allow(clippy::too_many_arguments)]
        pub fn driven(&mut self, i: usize, before: bool, f: f64, gap: f64, pox: f64, poy: f64, ox: f64, oy: f64, t: f64, x: f64, y: f64, z: f64, times: f64) {
            self.0.driven(&mut self.2, i, before, f, gap, [[pox, poy], [ox, oy]], t, [x, y, z], times);
        }
        /// numbers a wake, the places in one, numbers before them; a tile's side (m) and its texels
        pub fn sizes() -> Vec<f64> { vec![run::TRAIL as f64, run::NODES as f64, run::HEAD as f64, run::TILE, run::TEXELS] }
    }
}
#[cfg(feature = "wasm")]
pub use page::*;

#[cfg(test)]
mod tests {
    use crate::read::{water_at, FOOT, HEADER};

    /// a straight shore along z, the beach towards +x, the edge 5 m up, 0.1 m of water to 3 m
    fn block() -> Vec<f32> {
        let (c, n) = (16usize, 64usize);
        let mut b = vec![0.0; HEADER + c * 8 + c * n * 2];
        b[0] = 1.0; b[2] = c as f32; b[3] = 8.0; b[4] = n as f32; b[5] = HEADER as f32; b[6] = (HEADER + c * 8) as f32; b[8] = 22.0;
        for j in 0..c {
            b[HEADER + j * 8..HEADER + j * 8 + 8].copy_from_slice(&[100.0, j as f32, 1.0, 0.0, 5.0, 0.5, 6.0, 0.0]);
            for i in 0..n {
                let s = FOOT + (22.0 - FOOT) * i as f32 / (n - 1) as f32;
                b[HEADER + c * 8 + (j * n + i) * 2] = if s < 3.0 { 0.1 } else { 0.0 };
            }
        }
        b
    }
    #[test]
    fn reads() {
        let b = block();
        let w = water_at(&b, 101.0, 7.3).unwrap();
        assert!((w.s - 1.0).abs() < 1e-4 && (w.depth - 0.1).abs() < 1e-4 && (w.level - 0.16).abs() < 1e-4 && w.tip == 5.0 && w.high == 6.0);
        assert_eq!(water_at(&b, 106.0, 7.3).unwrap().depth, 0.0);
        let sea = water_at(&b, 90.0, 7.3).unwrap();
        assert!((sea.depth - 0.6).abs() < 1e-4 && sea.level == 0.0);
        assert!(water_at(&b, 100.0, 60.0).is_none());
        assert!(water_at(&[], 0.0, 0.0).is_none());
    }
}
