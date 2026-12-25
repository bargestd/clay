//! Accra's selling points (Kobina, 19 Dec 2026: docs/worklog/markets-session.md): umbrella stands, booths, kiosks, market
//! and street sellers' goods. A stand is a recipe of pieces shared by all of them (tools/trade/pack.py), so one in the
//! city is a record of REC numbers, and only those near the camera are ever made into their pieces.
//!
//!   new         the recipes (trade.bin's table)
//!   set_city    the city's own (pipeline/accra_pipeline/trade.py), once; kept by 128 m cells
//!   set_placed  the ones placed from the editor's asset library
//!   set_fronts  the goods open shops put out, a chunk at a time as its building detail comes (src/gen/buildingDetail.ts)
//!   set_edits   the city's own as the editor changed them, each known by its record (`find`: what the city has where)
//!   select      which are drawn at which level, on a refresh (8 m of travel or a new view: src/render/trade.ts), never a
//!               frame: only the cells in reach are looked at, so its cost is the preset's reach and not the city's size
//!   asked/grounded  the ground under the ones seen for the first time (the drawn ground is the page's)
//!   pick, within    what a click meets; what stands in a block (the editor)
//!   near            the stands round a place, for their sellers and customers (the simulation's)
//!   city_solids, solids, knock   a block's solids for the game, the placed ones', and one a car has knocked loose
//!
//!   set_drinks, drinks_*  the bottles, glasses and ice of the stands nearest the eye, one by one (drinks.rs); bottle_points,
//!               bottle_faces, the mesh they are drawn on (bottles.rs)
//!
//! Levels: near, the recipe's pieces (each its own mesh, its clear parts another); mid, the recipe in one mesh; far, a few
//! plain boxes and cones, two meshes for every far stand there is. A near stand is in its mid mesh's list too, marked: the
//! page draws it in the shadow pass only, so a stand of twenty pieces casts its shadow in one draw.
mod barlight;
mod bottles;
mod drinks;
mod seats;
use barlight::BarLamps;
use drinks::{piece_at, Drinks, Want, BOTTLE};
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

/** floats a stand: recipe, x, y (local metres), z (the foot; NaN: on the ground), heading (radians clockwise from north,
 *  the way its front looks), seed, colours A, B, C (0xRRGGBB + 1; 0 the recipe's own by its seed), size (0: 1), how full
 *  (0..1), age (0..1), flags (1 never shuts, 2 on a raised footway), spare */
pub const REC: usize = 14;
/** floats an edit of one of the city's: its record's index (`find`), what is changed (E_ bits), then the record it becomes */
pub const EDIT: usize = 2 + REC;
const E_HIDDEN: u32 = 1;
/** what an edit is of, `find`, is the nearest of its kind within this of where the city had it (m), up and down as well: the
 *  stands of a cluster are 0.8 m apart at least, a bar's shelf boards 0.37 */
const SAME: f32 = 0.35;
const CELL: f32 = 128.0;
/** what is drawn is told from the nearest crossing of a grid this wide (m) to the eye (`origin_x`) */
const ORIGIN: f32 = 128.0;
/** the side of the long recipes' cells (m) */
const LONG: f32 = 128.0;
/** a shop's goods among a chunk's props (src/gen/buildingDetail.ts BPROP.shopFront), and whose they are */
const FRONT: f32 = 46.0;
const OF_SHOP: i32 = i32::MIN;
/** a raised footway over the ground (m: src/gen/roadKinds.ts SIDEWALK_UP) */
const RAISED: f32 = 0.13;
/** the game's number for a stand among its street furniture (wasm/accra-phys lib.rs STAND, src/game/shared.ts STAND) */
const STAND: f32 = 47.0;
/** and for what no car moves (its large billboard's mast) */
const FIXED: f32 = 12.0;
/** the steepest a stand leans with the ground (its pole and posts stay upright, its table runs with it) */
const SLOPE: f32 = 0.14;
/** stands whose ground is asked for at a refresh, four points each */
const ASK: usize = 128;
/** floats a stand in `crowd` (wasm/accra-sim hawk.rs STAND_F, src/npc/layout.ts SimStands) */
const CROWD_F: usize = 47;
/** floats a recipe and a piece of one in the table (tools/trade/pack.py) */
const RECIPE: usize = 32;
const PIECE: usize = 20;
/** the two meshes every far stand is made of */
const FAR_BOX: usize = 0;

#[derive(Clone, Copy, Default)]
struct Recipe {
    first: usize,
    count: usize,
    far: usize,
    far_count: usize,
    /** the recipe's colours: where in the colour table, how many, for A, B and C */
    pal: [(usize, usize); 3],
    radius: f32,
    height: f32,
    mid: i32,
    open: f32,
    close: f32,
    shut: i32,
    level: bool,
    /** its box: middle, size */
    bx: [f32; 6],
    /** all that is solid of it in one box: middle, half its size (0: nothing is) */
    solid: [f32; 6],
    /** it is walked into (a shed on its posts): its boxes one by one, in the table of them, none of it knocked over */
    posts: (usize, usize),
    /** its far form is seen past the others' reach (a beach's umbrellas: `set_long`) */
    long: bool,
    /** nothing stands behind what it holds: an umbrella's shade, a table in the open */
    airy: bool,
    /** the places its pieces keep for bottles, glasses and ice (0: it sells none) */
    drinks: usize,
    /** nothing of it is a mesh of its own at the near level, only bottles and glasses, that have their own cap (`Quality.
     *  drinksMost`), or it says that what there is besides is little: it does not count toward `near_cap` */
    light: bool,
}

#[derive(Clone, Copy)]
struct Piece {
    mesh: i32,
    clear: i32,
    /** its solid and its clear mesh at arm's reach (NO_CLOSE: none of its own) */
    close: [i32; 2],
    at: [f32; 3],
    turn: f32,
    tilt: [f32; 2],
    scale: [f32; 3],
    stock: f32,
    chance: f32,
    jit: f32,
    jit_turn: f32,
    /** one of `of` alternatives, the `k`th, of the group `group` (0 none) */
    group: u32,
    k: u32,
    of: u32,
    /** its number in the middle mesh when a stand may be without it (1..=11; 0: always there, or never in that mesh) */
    slot: u32,
    /** the set of places its drinks stand in, + 1 (0: none) */
    set: usize,
}

#[derive(Clone, Copy)]
struct Stand {
    recipe: usize,
    x: f32,
    y: f32,
    /** its foot; NaN until the page has told it */
    z: f32,
    sin: f32,
    cos: f32,
    seed: u32,
    col: [f32; 3],
    size: f32,
    stock: f32,
    age: f32,
    flags: u32,
    /** the ground's slope along three's x and z */
    sx: f32,
    sz: f32,
    /** the ground itself: its height at the stand's middle over the foot, and its slope there (a kiosk stands level on it) */
    ground: [f32; 3],
    /** who of its people stands on another level than it does (a footway with a kerb, a drain's slabs, the soil behind): bits
        0 to 3 its customers, 8 its seller; 4 to 7 the customers with no place there (an open drain, the road) */
    feet: u32,
    /** a shed's or a sheet's goods, by their number in the same grid (NONE: it has none, or is no roof) */
    goods: u32,
    /** which of the city's it is (its record's index), or -1 - the placed one's */
    own: i32,
    /** its height is its record's (an editor's lift): only the slope is asked for, none */
    fixed: bool,
    /** knocked over by a car: its loose body is the game's to draw */
    down: bool,
    /** the light its bar's lamps give it, once its height is known (barlight.rs `on`; 0: none) */
    lit: f32,
}

/** lowbias32 (src/core/hash.ts hash32) */
#[inline]
fn hash(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x21f0_aaad);
    x ^= x >> 15;
    x = x.wrapping_mul(0x735a_2d97);
    x ^ (x >> 15)
}
#[inline]
fn unit(h: u32) -> f32 {
    (h >> 8) as f32 / 16_777_216.0
}

/** whether a stand has its recipe's `n`th piece: its stock, the piece's chance, which of a group's alternatives it took */
#[inline]
fn has(p: &Piece, s: &Stand, n: usize) -> bool {
    s.stock >= p.stock
        && (p.chance >= 1.0 || unit(hash(s.seed ^ n as u32 ^ 0x9e37_0000)) < p.chance)
        && (p.group == 0 || hash(s.seed ^ p.group.wrapping_mul(0x85eb_ca6b)) % p.of == p.k)
}
/** an instance's fourth number, 24 bits, exact in a float: its age (6), its seed (6), for the shadows alone (1), and for a
 *  middle mesh the pieces this stand is without, by their slots (11), for a piece how cold its drinks are (2) */
fn look(pieces: &[Piece], r: &Recipe, s: &Stand, middle: bool, shadow_only: bool) -> f32 {
    let mut w = (s.age.clamp(0.0, 1.0) * 63.0) as u32 | (s.seed & 63) << 6 | (shadow_only as u32) << 12;
    if !middle {
        w |= chill(s) << 13;
    } else {
        for (n, p) in pieces[r.first..r.first + r.count].iter().enumerate() {
            if p.slot > 0 && !has(p, s, n) {
                w |= 1 << (12 + p.slot.min(11));
            }
        }
    }
    w as f32
}

/** how cold its drinks are, 0 warm to 3 iced: its record's flags (bits 2 to 4, one over), else by its seed: most keep them
 *  on ice of some sort */
fn chill(s: &Stand) -> u32 {
    match s.flags >> 2 & 7 {
        0 => [0, 0, 0, 1, 1, 2, 2, 2, 2, 3][(hash(s.seed ^ 0x1ce_c01d) % 10) as usize],
        k => (k - 1).min(3),
    }
}

/** the light of the bar's lamps on a stand: at the middle of its goods, or 0.6 m up a tall one (no height yet: none) */
fn lamplit(bar: &BarLamps, recipes: &[Recipe], s: &Stand) -> f32 {
    bar.on([s.x, s.z + (recipes[s.recipe].height * s.size * 0.5).min(0.6), -s.y])
}

/** below 0: its lamp is out */
fn out_lamp(w: f32, dark: bool) -> f32 {
    if dark { -w.max(1.0) } else { w }
}

const NONE: u32 = u32::MAX;
const NO_CLOSE: [i32; 2] = [-2, -2];

#[derive(Default)]
struct Grid {
    stands: Vec<Stand>,
    cells: HashMap<(i32, i32), Vec<u32>>,
    /** those of the long recipes, by cells of LONG m */
    longs: HashMap<(i32, i32), Vec<u32>>,
}
impl Grid {
    /** each roof finds the goods under it: the nearest stand with a seller, within 1.2 m */
    fn roofs(&mut self, people: &[[f32; 17]], lamps: &[[f32; 3]]) {
        for i in 0..self.stands.len() {
            let s = &self.stands[i];
            let sells = |r: usize| people.get(r).is_some_and(|p| p[3] >= 0.0);
            if sells(s.recipe) || !lamps.get(s.recipe).is_some_and(|l| l[1] >= 0.0) {
                continue;
            }
            let (x, y, mut best, mut at) = (s.x, s.y, 1.44f32, NONE);
            let cell = |v: f32| (v / CELL).floor() as i32;
            for gx in cell(x - 1.2)..=cell(x + 1.2) {
                for gy in cell(y - 1.2)..=cell(y + 1.2) {
                    for &k in self.cells.get(&(gx, gy)).map_or(&[][..], |v| v) {
                        let o = &self.stands[k as usize];
                        let d = (o.x - x).powi(2) + (o.y - y).powi(2);
                        if d < best && sells(o.recipe) {
                            (best, at) = (d, k);
                        }
                    }
                }
            }
            self.stands[i].goods = at;
        }
    }
    fn clear(&mut self) {
        self.stands.clear();
        self.cells.clear();
        self.longs.clear();
    }
    fn push(&mut self, s: Stand, long: bool) {
        if long {
            self.longs.entry(((s.x / LONG).floor() as i32, (s.y / LONG).floor() as i32)).or_default().push(self.stands.len() as u32);
        }
        let k = ((s.x / CELL).floor() as i32, (s.y / CELL).floor() as i32);
        self.cells.entry(k).or_default().push(self.stands.len() as u32);
        self.stands.push(s);
    }
}

#[wasm_bindgen]
pub struct Trade {
    recipes: Vec<Recipe>,
    pieces: Vec<Piece>,
    colours: Vec<f32>,
    /** the city's own as they came */
    city: Vec<f32>,
    edits: Vec<f32>,
    /** where the solids of the ones knocked over stood */
    downs: Vec<(f32, f32)>,
    /** what the loose ones are drawn with, by where they stood (`knock`; none: no stand stood there), and the last `loose`:
     *  a matrix, then an instance */
    looks: HashMap<(u32, u32), Option<[f32; 9]>>,
    drawn: [f32; 20],
    /** the boxes of the recipes walked into: middle, half the size */
    posts: Vec<f32>,
    /** who stands at each recipe (set_people), and what in it is sat on and sat at (set_seats: seats.rs) */
    people: Vec<[f32; 17]>,
    seats: Vec<Vec<seats::Place>>,
    /// each recipe's lamp (set_lamps)
    lamps: Vec<[f32; 3]>,
    /** the stations: middle and reach */
    stations: Vec<f32>,
    /** the city's, the placed, the goods out in front of the shops (set_fronts), and the hawkers' stores by their lights
     *  (set_bases) */
    grids: [Grid; 4],
    /** the recipe each kind of shop puts out, and each chunk's goods as its job gives them: x, y, heading, what it sells and its seed */
    front_of: Vec<u32>,
    fronts: HashMap<u32, Vec<[f32; 4]>>,
    fronts_moved: bool,
    mats: Vec<Vec<f32>>,
    insts: Vec<Vec<f32>>,
    /** the light the lamps give each of them (barlight.rs `on`), and those lamps */
    lits: Vec<Vec<f32>>,
    bar: BarLamps,
    shown: [u32; 3],
    /** stands whose ground is asked for: which grid, which; and their four points (x, y), and the heights the page writes */
    ask: Vec<(u8, u32)>,
    points: Vec<f64>,
    /** how near a stand's goods are drawn as at arm's reach (m); the nearest stand in its pieces at the last select (m) */
    close: f32,
    near_cap: usize,
    /** how far the long recipes' far form is drawn (m; 0: as the others) */
    long: f32,
    closest: f32,
    heights: Vec<f64>,
    drinks: Drinks,
    /** how far the eye may go before the lists are due again, for the drinks' sake (m) */
    step: f32,
    /** a middle mesh's instances that the shadow pass alone draws: near stands (their pieces are drawn), and those out of the view
     *  whose shadow may fall in it. Which mesh, its matrix, its instance, its light: last in their lists, after the `seen` ones */
    unseen: Vec<(usize, [f32; 16], [f32; 4], f32)>,
    seen: Vec<u32>,
}

/// how far the eye may go before the stands are chosen again where one that is near was left out for being out of the view (m), and
/// how far out of it that one is at least: a step along two axes at once, and a little
const BESIDE: f32 = 1.5;
const BESIDE_OUT: f32 = 2.2;
/// the same for a middle mesh's: the page asks again within 8 m along either axis (src/render/trade.ts REFRESH). Within ROUND it is
/// as a near one's: what stands round the eye fills those 12 m by itself (85 shelves of a bar's fridges on Low, 31 of them in view)
const PAST_OUT: f32 = 12.0;
const ROUND: f32 = 30.0;

#[wasm_bindgen]
impl Trade {
    /// `meshes`: how many the pack has; `recipes`, `pieces`, `colours`: its tables
    #[wasm_bindgen(constructor)]
    pub fn new(meshes: usize, recipes: &[f32], pieces: &[f32], colours: &[f32]) -> Trade {
        let mut r = recipes
            .chunks_exact(RECIPE)
            .map(|r| Recipe {
                first: r[0] as usize,
                count: r[1] as usize,
                far: r[2] as usize,
                far_count: r[3] as usize,
                pal: [(r[4] as usize, r[5] as usize), (r[6] as usize, r[7] as usize), (r[8] as usize, r[9] as usize)],
                radius: r[10],
                height: r[11],
                mid: r[12] as i32,
                open: r[13],
                close: r[14],
                shut: r[15] as i32,
                level: r[16] > 0.5,
                bx: [r[17], r[18], r[19], r[20], r[21], r[22]],
                solid: [0.0; 6],
                posts: (0, 0),
                long: r[23] > 0.5,
                airy: r[24] > 0.5,
                drinks: 0,
                light: r[25] > 0.5,
            })
            .collect::<Vec<_>>();
        let p = pieces
            .chunks_exact(PIECE)
            .map(|p| Piece {
                mesh: p[0] as i32,
                clear: p[1] as i32,
                close: NO_CLOSE,
                at: [p[2], p[3], p[4]],
                turn: p[5],
                tilt: [p[6], p[7]],
                scale: [p[8], p[9], p[10]],
                stock: p[11],
                chance: p[12],
                jit: p[13],
                jit_turn: p[14],
                group: p[15] as u32,
                k: p[16] as u32,
                of: (p[17] as u32).max(1),
                slot: p[18] as u32,
                set: p[19] as usize,
            })
            .collect::<Vec<_>>();
        for r in &mut r {
            r.light |= r.count > 0 && p[r.first..r.first + r.count].iter().all(|p| p.mesh < 0 && p.clear < 0);
        }
        Trade {
            recipes: r,
            pieces: p,
            colours: colours.to_vec(),
            city: Vec::new(),
            edits: Vec::new(),
            downs: Vec::new(),
            looks: HashMap::new(),
            drawn: [0.0; 20],
            posts: Vec::new(),
            people: Vec::new(),
            seats: Vec::new(),
            lamps: Vec::new(),
            stations: Vec::new(),
            grids: std::array::from_fn(|_| Grid::default()),
            front_of: Vec::new(),
            fronts: HashMap::new(),
            fronts_moved: false,
            mats: vec![Vec::new(); meshes],
            insts: vec![Vec::new(); meshes],
            lits: vec![Vec::new(); meshes],
            bar: BarLamps::default(),
            shown: [0; 3],
            ask: Vec::with_capacity(ASK),
            points: Vec::with_capacity(ASK * 8),
            heights: vec![0.0; ASK * 4],
            close: 0.0,
            near_cap: 0,
            long: 0.0,
            closest: f32::INFINITY,
            drinks: Drinks::default(),
            step: f32::INFINITY,
            unseen: Vec::new(),
            seen: vec![0; meshes],
        }
    }

    /// the drinks' places at the end of trade.bin (drinks.rs `put`)
    pub fn set_drinks(&mut self, sets: &[f32], places: &[f32], lists: &[f32], items: &[u32]) {
        self.drinks.put(sets, places, lists, items);
        for r in &mut self.recipes {
            r.drinks = self.drinks.of(&self.pieces[r.first..r.first + r.count]);
        }
    }
    /// within `reach` m of the eye a stand's drinks are drawn one by one, `most` at most (Quality.drinks), seen through nearer than
    /// `real`; what their meshes' distances are taken by; each list's room (drinks.rs LISTS); the ice's reach and room; how near
    /// their feet are drawn
    #[allow(clippy::too_many_arguments)]
    pub fn set_drink_reach(&mut self, reach: f32, most: usize, real: f32, near: f32, room: &[u32], ice_to: f32, ice_room: usize, feet_to: f32) {
        self.drinks.set_reach(reach, most, real, near, room, ice_to, ice_room, feet_to);
    }
    /// from how far off each mesh is good enough for each drink (bottles.rs `bottle_needs`)
    pub fn set_drink_needs(&mut self, needs: &[f32]) {
        self.drinks.set_needs(needs);
    }
    /// the drinks of the last `select` dealt to their meshes again, the eye having gone further than `drinks_step` (three's axes)
    pub fn deal_drinks(&mut self, cx: f32, cy: f32, cz: f32) {
        let o = self.drinks.origin;
        self.drinks.deal([cx - o[0], cy, cz + o[1]]);
    }
    /// how far the eye may go before they are dealt again (m; infinite: there are none)
    pub fn drinks_step(&self) -> f32 {
        self.drinks.step()
    }
    /// how far off the nearest of them is (m)
    pub fn drinks_nearest(&self) -> f32 {
        self.drinks.nearest()
    }
    /// the bottles of a list after a `select` or a `deal_drinks` (drinks.rs LISTS; after them the lumps of ice near and further, the
    /// mugs' handles near, further and plain, those whose feet are drawn), BOTTLE floats each at `drinks_ptr`
    pub fn drinks_count(&self, level: usize) -> u32 {
        (self.drinks.list(level).len() / BOTTLE) as u32
    }
    pub fn drinks_ptr(&self, level: usize) -> *const f32 {
        self.drinks.list(level).as_ptr()
    }
    /// how far the eye may go before the stands are chosen again (m; infinite: none has drinks to draw soon, and none near was left out
    /// for being beside the view)
    pub fn stands_step(&self) -> f32 {
        self.step
    }
    /// what somebody carries on their head: the bottles of a set in its own frame, packed one of 64 ways (BOTTLE floats each;
    /// src/render/tradeLoads.ts, once for each look at loading; its painted faces are told the same `look`)
    pub fn carried_drinks(&mut self, set: usize, look: u32, chill: u32) -> Vec<f32> {
        let Some(mut s) = self.stand(&[0.0, 0.0, 0.0, 0.0, 0.0, (977 + look * 131) as f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, (chill.min(3) + 1 << 2) as f32, 0.0], -1) else { return Vec::new() };
        s.seed = s.seed & !63 | look & 63;
        self.drinks.clear();
        self.drinks.lay(set, &[1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0], &s, 0, false, [0.0; 3], None);
        let out = self.drinks.bottles();
        self.drinks.clear();
        out
    }

    /// the pieces as they are at arm's reach (trade_close.bin, Quality.tradeClose): within `reach` m; `swaps` four numbers
    /// each: a piece's near solid and clear mesh and its close ones (-1: no such part), numbered on from the pack's own
    pub fn set_close(&mut self, reach: f32, meshes: usize, swaps: &[i32]) {
        self.close = reach;
        self.mats.resize(meshes.max(self.mats.len()), Vec::new());
        self.insts.resize(meshes.max(self.insts.len()), Vec::new());
        self.lits.resize(meshes.max(self.insts.len()), Vec::new());
        for p in &mut self.pieces {
            if let Some(q) = swaps.chunks_exact(4).find(|q| q[0] == p.mesh && q[1] == p.clear) {
                p.close = [q[2], q[3]];
            }
        }
    }
    /// how far the nearest stand drawn in its pieces is from the last `select`'s camera (m; infinite: none)
    pub fn closest(&self) -> f32 {
        self.closest
    }

    /// the recipes' solid boxes, seven floats each (the recipe, its middle and size in the stand's frame): a stand is
    /// solid as the one box round them
    pub fn set_solids(&mut self, boxes: &[f32]) {
        self.posts.clear();
        for (k, r) in self.recipes.iter_mut().enumerate() {
            r.solid = round_all(boxes, k as f32);
            // (posts round an empty middle: what is solid fills under a seventh of the box round it, two metres high)
            let q = r.solid;
            let own: Vec<f32> = boxes.chunks_exact(7).filter(|b| b[0] == k as f32).flat_map(|b| [b[1], b[2], b[3], b[4] / 2.0, b[5] / 2.0, b[6] / 2.0]).collect();
            let filled: f32 = own.chunks_exact(6).map(|b| b[3] * b[4] * b[5]).sum();
            if q[4] > 0.9 && q[3] > 1.0 && q[5] > 1.0 && filled < q[3] * q[4] * q[5] / 7.0 {
                r.posts = (self.posts.len() / 6, own.len() / 6);
                self.posts.extend(own);
            }
        }
    }

    /// the recipe a stand is at an hour: its own, its shut form for the night, or none (packed up and gone)
    fn now(&self, s: &Stand, hour: f32) -> Option<usize> {
        let r = &self.recipes[s.recipe];
        if s.flags & 1 != 0 || open(r, hour, s.seed) {
            Some(s.recipe)
        } else {
            usize::try_from(r.shut).ok()
        }
    }

    /// a roof whose goods are packed away for the night: its lamp is out, but for one in five left on for the watchman
    fn dark(&self, g: &Grid, s: &Stand, hour: f32) -> bool {
        g.stands.get(s.goods as usize).is_some_and(|o| self.now(o, hour).is_none()) && hash(s.seed ^ 0x51a7) % 5 != 0
    }

    /// whether a stand's solid box stands over a place
    fn stood_at(&self, recipe: usize, r: &[f32], x: f32, y: f32) -> bool {
        let q = &self.recipes[recipe].solid;
        let (dx, dy) = turned(r[4], if r[9] > 0.0 { r[9] } else { 1.0 }, q[0], q[2]);
        (r[1] + dx - x).powi(2) + (r[2] + dy - y).powi(2) < 0.09
    }

    /// a car has knocked over the stand whose solid box stood over (x, y): not drawn from now on. What its loose body is
    /// drawn with: its recipe, its box's middle over its foot (x, its underside, z), its size, its colours A, B, C, and
    /// its age and seed as an instance has them. Empty: none stands there
    pub fn knock(&mut self, x: f32, y: f32) -> Vec<f32> {
        let cell = |v: f32| (v / CELL).floor() as i32;
        for g in self.grids.iter_mut() {
            for gx in cell(x - 4.0)..=cell(x + 4.0) {
                for gy in cell(y - 4.0)..=cell(y + 4.0) {
                    for &i in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v) {
                        let s = &mut g.stands[i as usize];
                        // (as it stood: open, or in its shut form)
                        for r in [s.recipe as i32, self.recipes[s.recipe].shut] {
                            let Some(q) = self.recipes.get(r as usize).map(|r| r.solid) else { continue };
                            let (dx, dy) = ((s.cos * q[0] - s.sin * q[2]) * s.size, (-s.cos * q[2] - s.sin * q[0]) * s.size);
                            if q[3] > 0.0 && (s.x + dx - x).powi(2) + (s.y + dy - y).powi(2) < 0.09 {
                                if !s.down {
                                    s.down = true;
                                    self.downs.push((x, y));
                                }
                                return vec![r as f32, q[0], q[1] - q[4], q[2], s.size, s.col[0], s.col[1], s.col[2], look(&self.pieces, &self.recipes[r as usize], s, true, false)];
                            }
                        }
                    }
                }
            }
        }
        Vec::new()
    }

    /// the stand knocked loose that stood at (x, y), where its body is now: `p` and `q` the underside of its solid box and
    /// its turn (three's). Its matrix (column by column) and its instance are at `loose_ptr`, twenty numbers; no size when
    /// none stood there. Once a frame for each loose one (src/game/draw.ts drawLoose)
    #[allow(clippy::too_many_arguments)]
    pub fn loose(&mut self, x: f32, y: f32, px: f64, py: f64, pz: f64, qx: f64, qy: f64, qz: f64, qw: f64) {
        let key = (x.to_bits(), y.to_bits());
        let l = match self.looks.get(&key) {
            Some(l) => *l,
            None => {
                if self.looks.len() > 256 {
                    self.looks.clear();
                }
                let l = self.knock(x, y).try_into().ok();
                self.looks.insert(key, l);
                l
            }
        };
        self.drawn = [0.0; 20];
        self.drawn[15] = 1.0;
        let Some(l) = l else { return };
        let k = l[4] as f64;
        // (the stand's own foot from the middle of its box's underside, turned with it: three's applyQuaternion)
        let (vx, vy, vz) = (-l[1] as f64 * k, -l[2] as f64 * k, -l[3] as f64 * k);
        let (tx, ty, tz) = (2.0 * (qy * vz - qz * vy), 2.0 * (qz * vx - qx * vz), 2.0 * (qx * vy - qy * vx));
        let at = [vx + qw * tx + qy * tz - qz * ty + px, vy + qw * ty + qz * tx - qx * tz + py, vz + qw * tz + qx * ty - qy * tx + pz];
        // (three's compose)
        let (x2, y2, z2) = (qx + qx, qy + qy, qz + qz);
        let (xx, xy, xz, yy, yz, zz) = (qx * x2, qx * y2, qx * z2, qy * y2, qy * z2, qz * z2);
        let (wx, wy, wz) = (qw * x2, qw * y2, qw * z2);
        let m = [
            (1.0 - (yy + zz)) * k, (xy + wz) * k, (xz - wy) * k, 0.0,
            (xy - wz) * k, (1.0 - (xx + zz)) * k, (yz + wx) * k, 0.0,
            (xz + wy) * k, (yz - wx) * k, (1.0 - (xx + yy)) * k, 0.0,
            at[0], at[1], at[2], 1.0,
        ];
        for (o, v) in self.drawn.iter_mut().zip(m) {
            *o = v as f32;
        }
        self.drawn[16..].copy_from_slice(&l[5..]);
    }
    pub fn loose_ptr(&self) -> *const f32 {
        self.drawn.as_ptr()
    }

    /// what is solid of the city's own in a box of the ground, for its block's collision job (src/gen/collide.ts), which
    /// has the ground: PRIM_REC each, and in the last three whether the ground's height at the stand is still to be added
    /// (1) and the stand's own x, y
    pub fn city_solids(&self, x0: f32, y0: f32, x1: f32, y1: f32, hour: f32) -> Vec<f32> {
        let mut out = Vec::new();
        let cell = |v: f32| (v / CELL).floor() as i32;
        let g = &self.grids[0];
        for gx in cell(x0)..=cell(x1) {
            for gy in cell(y0)..=cell(y1) {
                for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                    let Some(r) = self.now(s, hour) else { continue };
                    let q = &self.recipes[r].solid;
                    if s.down || q[3] <= 0.0 || s.x < x0 || s.x >= x1 || s.y < y0 || s.y >= y1 {
                        continue;
                    }
                    // (on the ground: the job adds its height; at an editor's own height: that, and the job adds nothing)
                    let (foot, on) = if s.fixed { (s.z, 0.0) } else { (if s.flags & 2 != 0 { RAISED } else { 0.0 }, 1.0) };
                    self.row(&mut out, r, s, foot, [on, s.x, s.y]);
                }
            }
        }
        out
    }

    /// a stand's solid box, or its posts
    fn row(&self, out: &mut Vec<f32>, r: usize, s: &Stand, foot: f32, last: [f32; 3]) {
        let (rc, hd) = (&self.recipes[r], s.sin.atan2(s.cos));
        if rc.posts.1 == 0 {
            return solid_row(out, &rc.solid, s.x, s.y, foot, hd, s.size, r, last);
        }
        for b in self.posts[rc.posts.0 * 6..(rc.posts.0 + rc.posts.1) * 6].chunks_exact(6) {
            let at = out.len();
            solid_row(out, b.try_into().unwrap(), s.x, s.y, foot, hd, s.size, r, last);
            (out[at + 8], out[at + 9]) = (FIXED, 0.0);
        }
    }

    /// the same of the ones placed in the editor, `feet` the height each stands at
    pub fn placed_solids(&self, feet: &[f32], hour: f32) -> Vec<f32> {
        let mut out = Vec::new();
        for s in self.grids[1].stands.iter().filter(|s| !s.down) {
            let Some(r) = self.now(s, hour) else { continue };
            let (q, Some(&foot)) = (&self.recipes[r].solid, feet.get((-1 - s.own) as usize)) else { continue };
            if q[3] > 0.0 {
                self.row(&mut out, r, s, foot, [0.0; 3]);
            }
        }
        // (and the goods out in front of the shops, where the ground is known)
        for s in self.grids[2].stands.iter().filter(|s| !s.down && s.z.is_finite()) {
            if let Some(r) = self.now(s, hour).filter(|&r| self.recipes[r].solid[3] > 0.0) {
                self.row(&mut out, r, s, s.z, [0.0; 3]);
            }
        }
        out
    }

    fn stand(&self, r: &[f32], own: i32) -> Option<Stand> {
        let recipe = r[0] as usize;
        if r[0] < 0.0 || recipe >= self.recipes.len() || !r[1].is_finite() || !r[2].is_finite() {
            return None;
        }
        let seed = hash(r[5] as u32 ^ 0x5bd1_e995);
        let col = std::array::from_fn(|k| if r[6 + k] > 0.0 { r[6 + k] - 1.0 } else { self.own_colour(recipe, r[5], k) });
        let (sin, cos) = r[4].sin_cos();
        let mut s = Stand {
            recipe,
            x: r[1],
            y: r[2],
            z: r[3],
            sin,
            cos,
            seed,
            col,
            size: if r[9] > 0.0 { r[9] } else { 1.0 },
            stock: r[10],
            age: r[11].clamp(0.0, 1.0),
            flags: r[12] as u32,
            sx: 0.0,
            sz: 0.0,
            ground: [0.0; 3],
            feet: r[13] as u32,
            goods: NONE,
            own,
            fixed: r[3].is_finite(),
            lit: 0.0,
            down: self.downs.iter().any(|d| self.stood_at(recipe, r, d.0, d.1) || usize::try_from(self.recipes[recipe].shut).is_ok_and(|k| self.stood_at(k, r, d.0, d.1))),
        };
        s.lit = lamplit(&self.bar, &self.recipes, &s);
        Some(s)
    }

    /// the colour (0xRRGGBB) a stand of a seed picks for itself where none is set: `k` 0 its A, 1 its B, 2 its C
    pub fn own_colour(&self, recipe: usize, seed: f32, k: usize) -> f32 {
        match self.recipes.get(recipe).and_then(|r| r.pal.get(k)) {
            // (below 0: the same as its A, an umbrella of one colour)
            Some(&(at, n)) if n > 0 => match self.colours[at + hash(hash(seed as u32 ^ 0x5bd1_e995) ^ (k as u32 + 11)) as usize % n] {
                c if c < 0.0 && k > 0 => self.own_colour(recipe, seed, 0),
                c => c.max(0.0),
            },
            _ => 0xff_ffff as f32,
        }
    }

    /// the city's own: REC floats each, all of them, once
    pub fn set_city(&mut self, recs: &[f32]) {
        self.city = recs.to_vec();
        self.lay_city();
    }

    /// the city's own as the pipeline packs them (public/data/v1/stands.bin, pipeline/accra_pipeline/trade.py: "TRD2", the
    /// count, the cells, each cell's place and first stand, then the columns); how many there are, 0 for another file
    pub fn set_city_file(&mut self, b: &[u8]) -> u32 {
        self.city = unpack(b).unwrap_or_default();
        let tail = 12 + b.get(8..12).map_or(0, |c| u32::from_le_bytes(c.try_into().unwrap()) as usize) * 8 + self.city.len() / REC * (8 + wide(b).unwrap_or(1));
        let word = |o: usize| b.get(o..o + 4).map(|v| u32::from_le_bytes(v.try_into().unwrap()));
        let n = word(tail).unwrap_or(0) as usize * 3;
        self.stations = b.get(tail + 4..tail + 4 + n * 4).map_or(Vec::new(), |t| t.chunks_exact(4).map(|v| f32::from_le_bytes(v.try_into().unwrap())).collect());
        // (the colours some of them were given: the beaches' blocks, each vendor's umbrellas of one pattern)
        let looks = tail + 4 + n * 4;
        if b.get(looks..looks + 4) == Some(b"LOOK") {
            for i in 0..word(looks + 4).unwrap_or(0) as usize {
                let at = looks + 8 + i * 16;
                let Some(r) = word(at).and_then(|k| self.city.get_mut(k as usize * REC..(k as usize + 1) * REC)) else { break };
                for (k, c) in r[6..9].iter_mut().enumerate() {
                    *c = word(at + 4 + k * 4).unwrap_or(0) as f32;
                }
            }
        }
        // (and the height of those that stand on a bar's floor, not on the ground)
        let floors = looks + if b.get(looks..looks + 4) == Some(b"LOOK") { 8 + word(looks + 4).unwrap_or(0) as usize * 16 } else { 0 };
        if b.get(floors..floors + 4) == Some(b"HIGH") {
            for i in 0..word(floors + 4).unwrap_or(0) as usize {
                let at = floors + 8 + i * 8;
                let (Some(k), Some(z)) = (word(at), word(at + 4)) else { break };
                if let Some(r) = self.city.get_mut(k as usize * REC + 3) {
                    *r = f32::from_bits(z);
                }
            }
        }
        self.lay_city();
        (self.city.len() / REC) as u32
    }

    /// the editor's changes to the city's own (EDIT floats each), all of them each time
    pub fn set_edits(&mut self, edits: &[f32]) {
        self.edits = edits.to_vec();
        self.lay_city();
    }

    fn lay_city(&mut self) {
        // (in the order of the city's own, so one walk meets each)
        let mut by: Vec<(usize, usize)> = self.edits.chunks_exact(EDIT).enumerate().map(|(k, e)| (e[0] as usize, k)).collect();
        by.sort_unstable();
        let mut by = by.into_iter().peekable();
        let mut g = std::mem::take(&mut self.grids[0]);
        // (what is known of the ground stays known)
        let known: HashMap<i32, (f32, f32, f32, f32, f32, [f32; 3])> =
            g.stands.iter().filter(|s| !s.fixed && s.z.is_finite()).map(|s| (s.own, (s.x, s.y, s.z, s.sx, s.sz, s.ground))).collect();
        g.clear();
        for (i, r) in self.city.chunks_exact(REC).enumerate() {
            let mut e = None;
            while let Some((_, k)) = by.next_if(|q| q.0 <= i) {
                e = Some(k);
            }
            let s = match e {
                Some(k) => {
                    let e = &self.edits[k * EDIT..(k + 1) * EDIT];
                    if e[1] as u32 & E_HIDDEN != 0 {
                        continue;
                    }
                    self.stand(&e[2..], i as i32)
                }
                None => self.stand(r, i as i32),
            };
            if let Some(mut s) = s {
                if let Some(&(x, y, z, sx, sz, ground)) = known.get(&(i as i32)) {
                    if !s.fixed && x == s.x && y == s.y {
                        (s.z, s.sx, s.sz, s.ground) = (z, sx, sz, ground);
                    }
                }
                g.push(s, self.recipes[s.recipe].long);
            }
        }
        g.roofs(&self.people, &self.lamps);
        self.grids[0] = g;
        self.lay_fronts();
    }

    /// the city's own of a kind (its recipe) that stands where an edit says it did, by its record's index, or -1. `z`: its foot's
    /// height, of one on a floor or a shelf, where others stand right over it (NaN: on the ground, or not known)
    pub fn find(&self, kind: f32, x: f32, y: f32, z: f32) -> i32 {
        let (mut best, mut at) = (SAME * SAME, -1);
        for (i, r) in self.city.chunks_exact(REC).enumerate() {
            let (dx, dy) = (r[1] - x, r[2] - y);
            if r[0] != kind || dx.abs() >= SAME || dy.abs() >= SAME || z.is_finite() && !r[3].is_finite() {
                continue;
            }
            let dz = if z.is_finite() { r[3] - z } else { 0.0 };
            let d = dx * dx + dy * dy + dz * dz;
            if d < best {
                (best, at) = (d, i as i32);
            }
        }
        at
    }

    /// the ones placed from the asset library: REC floats each, all of them each time
    pub fn set_placed(&mut self, recs: &[f32]) {
        let mut g = std::mem::take(&mut self.grids[1]);
        g.clear();
        for (i, r) in recs.chunks_exact(REC).enumerate() {
            if let Some(s) = self.stand(r, -1 - i as i32) {
                g.push(s, self.recipes[s.recipe].long);
            }
        }
        g.roofs(&self.people, &self.lamps);
        self.grids[1] = g;
        self.lay_fronts();
    }

    /// the recipe each kind of shop puts outside (src/gen/openings.ts SHOP_KINDS' order)
    pub fn set_front_recipes(&mut self, of: &[u32]) {
        self.front_of = of.to_vec();
    }

    /// a chunk's props (src/gen/buildingDetail.ts: type, x, y, ground, heading, variant): the goods out in front of its
    /// shops are taken from them; none drops the chunk's
    pub fn set_fronts(&mut self, key: u32, props: &[f32]) {
        let list: Vec<[f32; 4]> = props.chunks_exact(6).filter(|p| p[0] == FRONT).map(|p| [p[1], p[2], p[4], p[5]]).collect();
        let had = if list.is_empty() {
            self.fronts.remove(&key).is_some()
        } else {
            self.fronts.insert(key, list);
            true
        };
        if had {
            self.lay_fronts();
        }
    }

    /// where the hawkers at red lights keep their stores now (the simulation's: src/render/tradeLoads.ts): x, y, height,
    /// heading each, of recipe `recipe`
    pub fn set_bases(&mut self, recipe: u32, at: &[f32]) {
        let mut g = std::mem::take(&mut self.grids[3]);
        g.clear();
        for b in at.chunks_exact(4) {
            // (its look is its corner's)
            let seed = (hash(b[0].round() as i32 as u32 ^ hash(b[1].round() as i32 as u32)) & 0xff_ffff) as f32;
            g.stands.extend(self.stand(&[recipe as f32, b[0], b[1], b[2], b[3], seed, 0.0, 0.0, 0.0, 0.0, 0.8, 0.4, 1.0, 0.0], OF_SHOP));
        }
        for (i, s) in g.stands.iter().enumerate() {
            g.cells.entry(((s.x / CELL).floor() as i32, (s.y / CELL).floor() as i32)).or_default().push(i as u32);
        }
        self.grids[3] = g;
    }

    /// whether the shops' goods are other than at the last call (their solids are asked for again)
    pub fn fronts_moved(&mut self) -> bool {
        std::mem::take(&mut self.fronts_moved)
    }

    /// the shops' goods into their grid, but where one of the city's stands or a placed one is in the way
    fn lay_fronts(&mut self) {
        let mut g = std::mem::take(&mut self.grids[2]);
        let known: HashMap<(u32, u32), (f32, f32, f32)> = g.stands.iter().filter(|s| s.z.is_finite()).map(|s| ((s.x.to_bits(), s.y.to_bits()), (s.z, s.sx, s.sz))).collect();
        g.clear();
        let cell = |v: f32| (v / CELL).floor() as i32;
        for p in self.fronts.values().flatten() {
            let v = p[3] as u32;
            let Some(&recipe) = self.front_of.get((v & 7) as usize) else { continue };
            let (x, y) = (p[0] + p[2].sin() * 0.8, p[1] + p[2].cos() * 0.8);
            let taken = self.grids[..2].iter().any(|o| {
                (cell(x - 4.0)..=cell(x + 4.0)).any(|gx| (cell(y - 4.0)..=cell(y + 4.0)).any(|gy| {
                    o.cells.get(&(gx, gy)).is_some_and(|l| l.iter().any(|&i| {
                        let s = &o.stands[i as usize];
                        (s.x - x).powi(2) + (s.y - y).powi(2) < (1.4 + self.recipes[s.recipe].radius * s.size * 0.7).powi(2)
                    }))
                }))
            });
            if taken {
                continue;
            }
            let seed = (v >> 3) as f32;
            let rec = [recipe as f32, p[0], p[1], f32::NAN, p[2], seed, 0.0, 0.0, 0.0, 0.0, 0.55 + 0.45 * unit(hash(v)), 0.15 + 0.6 * unit(hash(v ^ 0x77)), 0.0, 0.0];
            if let Some(mut s) = self.stand(&rec, OF_SHOP) {
                if let Some(&(z, sx, sz)) = known.get(&(s.x.to_bits(), s.y.to_bits())) {
                    (s.z, s.sx, s.sz) = (z, sx, sz);
                }
                g.push(s, self.recipes[s.recipe].long);
            }
        }
        self.grids[2] = g;
        self.fronts_moved = true;
    }

    /// which are drawn at which level: `view` viewCull.pack's 33 floats, the camera in three's axes, the levels' reach (m;
    /// near 0: none are made into pieces), the hour (0..24)
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, mid: f32, far: f32, hour: f32) {
        let vw = View::of(view);
        let (n2, m2, f2) = (near * near, mid * mid, far * far);
        self.mats.iter_mut().for_each(Vec::clear);
        self.insts.iter_mut().for_each(Vec::clear);
        self.lits.iter_mut().for_each(Vec::clear);
        self.shown = [0; 3];
        self.closest = f32::INFINITY;
        self.step = f32::INFINITY;
        self.unseen.clear();
        self.drinks.clear();
        self.ask.clear();
        self.points.clear();
        if cy.abs() > 20_000.0 || far <= 0.0 {
            return;
        }
        let (x, y) = (cx, -cz);
        self.drinks.origin = [(x / ORIGIN).round() * ORIGIN, (y / ORIGIN).round() * ORIGIN];
        self.drinks.lean = near <= 0.0;
        let n2 = self.near_reach(&vw, x, y, cy, near, hour, n2);
        let cell = |v: f32| (v / CELL).floor() as i32;
        let grids = std::mem::take(&mut self.grids);
        for (gi, g) in grids.iter().enumerate() {
            for gx in cell(x - far)..=cell(x + far) {
                for gy in cell(y - far)..=cell(y + far) {
                    let Some(list) = g.cells.get(&(gx, gy)) else { continue };
                    for &si in list {
                        let s = &g.stands[si as usize];
                        let (dx, dy) = (s.x - x, s.y - y);
                        if dx * dx + dy * dy > f2 || s.down {
                            continue;
                        }
                        if !s.z.is_finite() {
                            if self.ask.len() < ASK {
                                self.want(gi, si, s);
                            }
                            continue;
                        }
                        // (shut for the night: its shut form, or gone)
                        let Some(ri) = self.now(s, hour) else { continue };
                        let r = self.recipes[ri];
                        let dz = s.z - cy;
                        let d2 = dx * dx + dy * dy + dz * dz;
                        // (a bigger one holds its levels further out: a 6 m container by half as much again)
                        let k = (r.radius * s.size / 1.6).clamp(0.8, 1.6);
                        let k2 = k * k;
                        if d2 > f2 || !vw.keeps(s.x, s.z + r.height * s.size / 2.0, -s.y, (r.radius + r.height / 2.0) * s.size, r.height * s.size) {
                            continue;
                        }
                        let dark = self.dark(g, s, hour);
                        let s = &self.from_origin(s);
                        let is_near = d2 < n2 * k2;
                        let d = (d2.sqrt() - r.radius * s.size).max(0.0);
                        // (`keeps` lets by all within 30 m, whichever way the eye looks: more than half of what a bar holds)
                        let (mid_at, ball) = ([dx, dz + r.height * s.size / 2.0, -dy], (r.radius + r.height / 2.0) * s.size);
                        let seen = vw.ahead(mid_at, ball + BESIDE_OUT);
                        // (its drinks one by one, if it turns out there is room: below. A table with none on it is not waited for)
                        let past = d - self.drinks.reach;
                        let drinks = if r.drinks > 0 && past < self.step { self.drinks.held(&self.pieces[r.first..r.first + r.count], s) } else { 0 };
                        let within = drinks > 0 && past < 0.0;
                        let served = within && seen;
                        if drinks > 0 && !within {
                            self.step = self.step.min(past.max(1.5));
                        }
                        if !seen && (is_near || within) {
                            self.step = self.step.min(BESIDE);
                        }
                        if is_near {
                            self.shown[0] += 1;
                            self.closest = self.closest.min(d);
                            if seen {
                                self.lay(s, &r, r.first, r.count, dark, d < self.close);
                                if r.drinks > 0 && !served {
                                    self.painted(s, &r, dark);
                                }
                            }
                        }
                        let has_mid = d2 < m2 * k2 && r.mid >= 0;
                        // (its middle mesh throws the shadow of a near one, and is not in the picture itself)
                        let shade = is_near || !vw.ahead(mid_at, ball + if d < ROUND { BESIDE_OUT } else { PAST_OUT });
                        if shade && !is_near && has_mid && d < ROUND {
                            self.step = self.step.min(BESIDE);
                        }
                        if served {
                            let mid = has_mid.then(|| (r.mid as usize, if shade { self.unseen.len() } else { self.insts[r.mid as usize].len() }, shade));
                            self.drinks.wants.push(Want { d, stand: *s, recipe: ri, near: is_near, mid, dark, drinks });
                        }
                        if has_mid {
                            self.shown[1] += !is_near as u32;
                            let m = frame(s, [0.0; 3], 0.0, [0.0; 2], [1.0; 3]);
                            let w = out_lamp(look(&self.pieces, &r, s, true, is_near), dark);
                            if shade {
                                self.unseen.push((r.mid as usize, m, [s.col[0], s.col[1], s.col[2], w], s.lit));
                            } else {
                                self.put(r.mid as usize, &m, w, s.col, s.lit);
                            }
                        } else if !is_near {
                            self.shown[2] += 1;
                            self.lay(s, &r, r.far, r.far_count, dark, false);
                        }
                    }
                }
            }
        }
        let o = self.drinks.origin;
        self.serve([cx - o[0], cy, cz + o[1]], &vw);
        // the long recipes past the others' reach, by their own wide cells: far shapes only, a box and a cone each
        let l2 = self.long * self.long;
        if self.long > far {
            let wide = |v: f32| (v / LONG).floor() as i32;
            for (gi, g) in grids.iter().enumerate().filter(|(_, g)| !g.longs.is_empty()) {
                for gx in wide(x - self.long)..=wide(x + self.long) {
                    for gy in wide(y - self.long)..=wide(y + self.long) {
                        for &si in g.longs.get(&(gx, gy)).map_or(&[][..], |v| v) {
                            let s = &g.stands[si as usize];
                            let (dx, dy) = (s.x - x, s.y - y);
                            let flat = dx * dx + dy * dy;
                            if s.down || flat > l2 {
                                continue;
                            }
                            if !s.z.is_finite() {
                                if flat > f2 && self.ask.len() < ASK {
                                    self.want(gi, si, s);
                                }
                                continue;
                            }
                            let dz = s.z - cy;
                            let d2 = flat + dz * dz;
                            // (within the others' reach it is drawn above)
                            if d2 <= f2 || d2 > l2 {
                                continue;
                            }
                            let Some(ri) = self.now(s, hour) else { continue };
                            let r = self.recipes[ri];
                            if vw.keeps(s.x, s.z + r.height * s.size / 2.0, -s.y, (r.radius + r.height / 2.0) * s.size, r.height * s.size) {
                                self.shown[2] += 1;
                                self.lay(&self.from_origin(s), &r, r.far, r.far_count, false, false);
                            }
                        }
                    }
                }
            }
        }
        self.grids = grids;
        self.seen.clear();
        self.seen.extend(self.insts.iter().map(|i| (i.len() / 4) as u32));
        let unseen = std::mem::take(&mut self.unseen);
        for (mesh, m, i, lit) in &unseen {
            self.put(*mesh, m, i[3], [i[0], i[1], i[2]], *lit);
        }
        self.unseen = unseen;
    }

    /// what the matrices of the last `select` are told from (the city's x and y, m): the page sets the group there. Far from
    /// the city's middle a float knows a place to a millimetre, which is seen on a glass at arm's length
    pub fn origin_x(&self) -> f32 {
        self.drinks.origin[0]
    }
    pub fn origin_y(&self) -> f32 {
        self.drinks.origin[1]
    }
    fn from_origin(&self, s: &Stand) -> Stand {
        Stand { x: s.x - self.drinks.origin[0], y: s.y - self.drinks.origin[1], ..*s }
    }

    /// a stand's ground asked for: four points a metre round it
    fn want(&mut self, grid: usize, i: u32, s: &Stand) {
        self.ask.push((grid as u8, i));
        for (a, b) in [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)] {
            self.points.extend_from_slice(&[s.x as f64 + a, s.y as f64 + b]);
        }
    }

    /// How far the near level goes this time (squared): `n2`, or less where more than `near_cap` stands in view are within
    /// it, so a packed market costs no more than a row of stands does. (A bar's rows of bottles are not counted: `light`)
    fn near_reach(&self, vw: &View, x: f32, y: f32, cy: f32, near: f32, hour: f32, n2: f32) -> f32 {
        if self.near_cap == 0 || n2 <= 0.0 {
            return n2;
        }
        let (cell, r) = (|v: f32| (v / CELL).floor() as i32, near * 1.6);
        let mut at: Vec<f32> = Vec::with_capacity(self.near_cap * 4);
        for g in &self.grids {
            for gx in cell(x - r)..=cell(x + r) {
                for gy in cell(y - r)..=cell(y + r) {
                    for &si in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v) {
                        let s = &g.stands[si as usize];
                        let (dx, dy) = (s.x - x, s.y - y);
                        if s.down || !s.z.is_finite() || dx * dx + dy * dy > r * r {
                            continue;
                        }
                        let Some(ri) = self.now(s, hour) else { continue };
                        let rc = &self.recipes[ri];
                        if rc.light {
                            continue;
                        }
                        let (dz, k) = (s.z - cy, (rc.radius * s.size / 1.6).clamp(0.8, 1.6));
                        let d2 = (dx * dx + dy * dy + dz * dz) / (k * k);
                        if d2 < n2 && vw.keeps(s.x, s.z + rc.height * s.size / 2.0, -s.y, (rc.radius + rc.height / 2.0) * s.size, rc.height * s.size) {
                            at.push(d2);
                        }
                    }
                }
            }
        }
        if at.len() <= self.near_cap { n2 } else { *at.select_nth_unstable_by(self.near_cap, |a, b| a.total_cmp(b)).1 }
    }

    /// stands drawn at the near level at most (Quality.tradeNearCap; 0: all within its reach)
    pub fn set_near_cap(&mut self, n: usize) {
        self.near_cap = n;
    }

    /// how far the long recipes' far form is drawn (Quality.tradeLong, m; 0 or less than the others' reach: as the others)
    pub fn set_long(&mut self, reach: f32) {
        self.long = reach;
    }

    /// the drinks of the stands within their reach: one by one for the nearest, their painted faces told to fold away (the
    /// third colour below 0: src/render/trade.ts); past the cap the painted ones stay
    fn serve(&mut self, eye: [f32; 3], vw: &View) {
        if self.drinks.wants.is_empty() {
            return;
        }
        let one_by_one = self.drinks.share();
        let wants = std::mem::take(&mut self.drinks.wants);
        for (i, w) in wants.iter().enumerate() {
            let (s, r) = (&w.stand, self.recipes[w.recipe]);
            if i >= one_by_one {
                if w.near {
                    self.painted(s, &r, w.dark);
                }
                continue;
            }
            for n in 0..r.count {
                let p = self.pieces[r.first + n];
                if p.set > 0 && has(&p, s, n) {
                    // (its pieces lie about by a little, its middle mesh has each at its own place: where that is what is drawn,
                    // the drinks stand on its trays and round its straws)
                    let m = if w.near { piece_at(s, &p, n) } else { frame(s, p.at, p.turn, p.tilt, p.scale) };
                    self.drinks.lay(p.set - 1, &m, s, n, r.airy, eye, Some(vw));
                }
            }
            if let Some((mesh, at, shade)) = w.mid.filter(|_| !w.near || self.drinks.feet(w.d)) {
                let c = if shade { &mut self.unseen[at].2[2] } else { &mut self.insts[mesh][at + 2] };
                *c = -*c - 1.0;
            }
        }
        self.drinks.see(vw);
        self.drinks.deal(eye);
        self.drinks.wants = wants;
    }

    /// a near stand's drinks as the painted faces its middle mesh has
    fn painted(&mut self, s: &Stand, r: &Recipe, dark: bool) {
        let w = look(&self.pieces, r, s, false, false) as u32;
        for n in 0..r.count {
            let p = self.pieces[r.first + n];
            // (which of the stand's pieces: what they hold hangs on it)
            let w = out_lamp((w | (n as u32 & 127) << 15) as f32, dark);
            let mesh = if p.set > 0 { self.drinks.painted(p.set - 1) } else { -1 };
            if mesh >= 0 && has(&p, s, n) {
                let m = piece_at(s, &p, n);
                self.put(mesh as usize, &m, w, s.col, s.lit);
            }
        }
    }

    /// a stand's pieces `first..first + count` into their lists
    fn lay(&mut self, s: &Stand, r: &Recipe, first: usize, count: usize, dark: bool, close: bool) {
        let own = look(&self.pieces, r, s, false, false) as u32;
        for i in first..first + count {
            let p = self.pieces[i];
            if !has(&p, s, i - first) || p.mesh < 0 && p.clear < 0 {
                continue;
            }
            // (which of the stand's pieces, for the drinks that are part of its mesh: a fridge's third line)
            let w = out_lamp(if p.set > 0 { own | ((i - first) as u32 & 127) << 15 } else { own } as f32, dark);
            let m = piece_at(s, &p, i - first);
            let col = self.paints(i, s);
            let parts = if close && p.close != NO_CLOSE { p.close } else { [p.mesh, p.clear] };
            for k in parts {
                if k >= 0 {
                    self.put(k as usize, &m, w, col, s.lit);
                }
            }
        }
    }

    /// a piece's three colours: the stand's, or others the recipe gives it (a stool in its own)
    fn paints(&self, i: usize, s: &Stand) -> [f32; 3] {
        let at = self.colours.len() - self.pieces.len() * 3 + i * 3;
        let mut c = s.col;
        for (k, c) in c.iter_mut().enumerate() {
            let v = self.colours[at + k];
            // (-1 its own slot, -2 the stand's A, -3 its B, -4 its C, else a colour)
            *c = if v == -1.0 { s.col[k] } else if v < 0.0 { s.col[(-v) as usize - 2] } else { v };
        }
        c
    }

    fn put(&mut self, mesh: usize, m: &[f32; 16], w: f32, col: [f32; 3], lit: f32) {
        self.mats[mesh].extend_from_slice(m);
        self.insts[mesh].extend_from_slice(&[col[0], col[1], col[2], w]);
        self.lits[mesh].push(lit);
    }

    /// stands whose ground is wanted after a `select`: four points each at `points_ptr` (x, y as f64), their heights to be
    /// written at `heights_ptr` (f64), then `grounded`
    pub fn asked(&self) -> u32 {
        self.ask.len() as u32
    }
    pub fn points_ptr(&self) -> *const f64 {
        self.points.as_ptr()
    }
    pub fn heights_ptr(&self) -> *const f64 {
        self.heights.as_ptr()
    }
    /// the heights are written: the stands stand on the ground (another `select` draws them)
    pub fn grounded(&mut self) {
        for (&(g, i), h) in self.ask.iter().zip(self.heights.chunks_exact(4)) {
            self.fronts_moved |= g == 2;
            let Some(s) = self.grids[g as usize].stands.get_mut(i as usize) else { continue };
            let lim = |v: f64| (v as f32).clamp(-SLOPE, SLOPE);
            let mid = ((h[0] + h[1] + h[2] + h[3]) / 4.0) as f32;
            if self.recipes[s.recipe].level {
                // (a kiosk on its blocks: level, its floor over the highest corner, its blocks down to the lowest)
                s.z = mid + ((h.iter().cloned().fold(f64::MIN, f64::max) as f32) - mid) * 0.8;
                (s.sx, s.sz) = (0.0, 0.0);
            } else {
                s.z = mid;
                s.sx = lim((h[1] - h[0] + h[3] - h[2]) / 4.0);
                // (three's z is -y)
                s.sz = -lim((h[2] - h[0] + h[3] - h[1]) / 4.0);
            }
            if s.flags & 2 != 0 {
                s.z += RAISED;
            }
            let slope = |v: f64| (v as f32 / 4.0).clamp(-0.3, 0.3);
            s.ground = [mid - s.z, slope(h[1] - h[0] + h[3] - h[2]), -slope(h[2] - h[0] + h[3] - h[1])];
            s.lit = lamplit(&self.bar, &self.recipes, s);
        }
        self.ask.clear();
    }
    /// the lamps of the hand-built bars (barlight.rs LAMP floats each), all of them each time: what stands in them has their
    /// light where no real light reaches
    pub fn set_bar_lamps(&mut self, rows: &[f32]) {
        self.bar = BarLamps::of(rows);
        for s in self.grids.iter_mut().flat_map(|g| g.stands.iter_mut()) {
            s.lit = lamplit(&self.bar, &self.recipes, s);
        }
    }
    /// the ground moved (a sculpt, a road laid again): every stand on it asks again
    pub fn unground(&mut self) {
        for s in self.grids.iter_mut().flat_map(|g| g.stands.iter_mut()).filter(|s| !s.fixed) {
            s.z = f32::NAN;
        }
    }

    /// the stand a ray meets first (three's axes, `d` of length 1) within `far` m: how far along, which of the city's
    /// (its record's index; -1 - n the nth placed), its recipe, x, y, foot. Empty: none
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, far: f32) -> Vec<f32> {
        let (mut best, mut out) = (f32::INFINITY, Vec::new());
        let cell = |v: f32| (v / CELL).floor() as i32;
        // (a shop's goods are its building's: a click on them picks that)
        for g in &self.grids[..2] {
            for gx in cell(ox - far)..=cell(ox + far) {
                for gy in cell(-oz - far)..=cell(-oz + far) {
                    for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                        if !s.z.is_finite() || s.down {
                            continue;
                        }
                        if let Some(d) = hit(&frame(s, [0.0; 3], 0.0, [0.0; 2], [1.0; 3]), &self.recipes[s.recipe].bx, [ox, oy, oz], [dx, dy, dz]) {
                            if d < best && d <= far {
                                best = d;
                                out = vec![d, s.own as f32, s.recipe as f32, s.x, s.y, s.z];
                            }
                        }
                    }
                }
            }
        }
        out
    }

    /// the city's own as it came: its record
    pub fn record(&self, i: usize) -> Vec<f32> {
        self.city.get(i * REC..(i + 1) * REC).map_or(Vec::new(), |r| r.to_vec())
    }

    /// the city's own whose place, as the city has them, is in a box of the ground: their records' indices
    pub fn within(&self, x0: f32, y0: f32, x1: f32, y1: f32) -> Vec<u32> {
        self.city.chunks_exact(REC).enumerate().filter(|(_, r)| r[1] >= x0 && r[1] < x1 && r[2] >= y0 && r[2] < y1).map(|(i, _)| i as u32).collect()
    }

    /// the outlines of the city's and the placed stands in a box of the ground (and a kiosk's length round it), eight floats
    /// each (four corners, x and y), for what a house's yard is laid out with after them (wasm/accra-gen yard.rs `stands`)
    pub fn outlines(&self, x0: f32, y0: f32, x1: f32, y1: f32) -> Vec<f32> {
        const PAD: f32 = 5.0;
        let cell = |v: f32| (v / CELL).floor() as i32;
        let mut out = Vec::new();
        for g in &self.grids[..2] {
            for gx in cell(x0 - PAD)..=cell(x1 + PAD) {
                for gy in cell(y0 - PAD)..=cell(y1 + PAD) {
                    for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                        let (q, k) = (&self.recipes[s.recipe].solid, s.size);
                        if q[3] <= 0.0 || s.x < x0 - PAD || s.x > x1 + PAD || s.y < y0 - PAD || s.y > y1 + PAD {
                            continue;
                        }
                        for (a, b) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
                            // (the seller's place behind it, a metre, and an elbow's room on the other sides)
                            let (lx, lz) = ((q[0] + a * q[3]) * k + a * 0.25, (q[2] + b * q[5]) * k + if b > 0.0 { 1.0 } else { -0.2 });
                            out.extend_from_slice(&[s.x + s.cos * lx - s.sin * lz, s.y - s.sin * lx - s.cos * lz]);
                        }
                    }
                }
            }
        }
        out
    }

    /// the stands standing on known ground within `r` m of a place, the city's and the placed: 8 floats each (recipe, x, y,
    /// foot, heading's sine and cosine, size, seed), at most `cap`, for their people and their solids
    pub fn near(&self, x: f32, y: f32, r: f32, cap: usize, hour: f32) -> Vec<f32> {
        let mut out = Vec::new();
        let cell = |v: f32| (v / CELL).floor() as i32;
        for g in &self.grids {
            for gx in cell(x - r)..=cell(x + r) {
                for gy in cell(y - r)..=cell(y + r) {
                    for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                        let rc = &self.recipes[s.recipe];
                        if out.len() >= cap * 8 {
                            return out;
                        }
                        if s.z.is_finite() && !s.down && (s.x - x).powi(2) + (s.y - y).powi(2) < r * r && (s.flags & 1 != 0 || open(rc, hour, s.seed)) {
                            out.extend_from_slice(&[s.recipe as f32, s.x, s.y, s.z, s.sin, s.cos, s.size, (s.seed & 0xff_ffff) as f32]);
                        }
                    }
                }
            }
        }
        out
    }

    /// the ground the stands take within `r` m of a place, for the grass to be kept off it (src/render/grassPress.ts), as
    /// its two attributes take them, one after the other, four floats a stand in each, in three's axes: the middle of what
    /// is solid of it and its foot (x, y, z, 0); the way its width runs (x, z), half its depth and its width. Shut ones too:
    /// the ground under them is as trodden
    pub fn press_boxes(&self, x: f32, y: f32, r: f32, cap: usize) -> Vec<f32> {
        let (mut out, mut run) = (Vec::with_capacity(cap * 8), Vec::with_capacity(cap * 4));
        let cell = |v: f32| (v / CELL).floor() as i32;
        'all: for g in &self.grids {
            for gx in cell(x - r)..=cell(x + r) {
                for gy in cell(y - r)..=cell(y + r) {
                    for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                        let q = &self.recipes[s.recipe].solid;
                        if q[3] <= 0.0 || s.down || !s.z.is_finite() || (s.x - x).powi(2) + (s.y - y).powi(2) > r * r {
                            continue;
                        }
                        if out.len() >= cap * 4 {
                            break 'all;
                        }
                        let (mx, mz, k) = (q[0] * s.size, q[2] * s.size, s.size);
                        let (e, n) = (s.x + s.cos * mx - s.sin * mz, s.y - s.sin * mx - s.cos * mz);
                        out.extend_from_slice(&[e, s.z, -n, 0.0]);
                        run.extend_from_slice(&[s.cos, s.sin, q[5] * k, q[3] * k]);
                    }
                }
            }
        }
        out.append(&mut run);
        out
    }

    /// the stations nearest a place, at most `cap`: middle (east, north) and reach each, for the porters (hawk.rs
    /// set_porters)
    pub fn stations_near(&self, x: f32, y: f32, cap: usize) -> Vec<f32> {
        let d = |c: &[f32]| (c[0] - x).powi(2) + (c[1] - y).powi(2);
        let mut v: Vec<&[f32]> = self.stations.chunks_exact(3).collect();
        v.sort_unstable_by(|a, b| d(a).total_cmp(&d(b)));
        v.into_iter().take(cap).flatten().copied().collect()
    }

    /// who stands at each recipe's stands, seventeen floats a recipe: the seller's x, height and z, the pose (-1 nobody, 0
    /// standing, 1 seated), how many places customers have, four of those (x, z), and what each does there (hawk.rs STAND_F)
    pub fn set_people(&mut self, t: &[f32]) {
        self.people = t.chunks_exact(17).map(|q| q.try_into().unwrap()).collect();
    }

    /// what in the recipes is sat on, and the tables: eight floats each (seats.rs Place, after the recipe's number)
    pub fn set_seats(&mut self, t: &[f32]) {
        self.seats = vec![Vec::new(); self.recipes.len()];
        for q in t.chunks_exact(8) {
            if let Some(l) = self.seats.get_mut(q[0] as usize) {
                l.push(seats::Place::from(q));
            }
        }
    }

    /// where each recipe's lamp hangs: three floats a recipe, x, height (below 0: it has none), z
    pub fn set_lamps(&mut self, t: &[f32]) {
        self.lamps = t.chunks_exact(3).map(|q| q.try_into().unwrap()).collect();
    }

    /// the lamps of the stands open near a place, the nearest `cap` of them, as records of the local lights (20 floats:
    /// src/render/lights/records.ts writeLight): a bare LED bulb each, most of them cool, one in three warm
    pub fn lamps(&self, x: f32, y: f32, r: f32, cap: usize, hour: f32) -> Vec<f32> {
        const COOL: [f32; 3] = [1.03, 0.98, 1.1];
        const WARM: [f32; 3] = [1.62, 0.87, 0.36];
        let mut out = Vec::with_capacity(cap * 20);
        for s in self.around(x, y, r, cap, hour, |s| self.lamps.get(s.recipe).is_some_and(|l| l[1] >= 0.0)) {
            if self.dark(&self.grids[(s.own < 0) as usize], s, hour) {
                continue;
            }
            let (l, h) = (&self.lamps[s.recipe], hash(s.seed ^ 0x1a3f));
            let (lx, lz, c) = (l[0] * s.size, l[2] * s.size, if h % 3 == 0 { WARM } else { COOL });
            let cd = 34.0 + 30.0 * unit(hash(h));
            // (the stand's own frame as `knock` has it; the world's z south)
            let (e, n) = (s.x + s.cos * lx - s.sin * lz, s.y - s.sin * lx - s.cos * lz);
            out.extend_from_slice(&[e, s.z + l[1] * s.size, -n, 6.5, 0.0, 0.0, 0.0, -2.0, c[0] * cd, c[1] * cd, c[2] * cd, 1.0, 0.04, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        out
    }

    /// the stands open near a place, the nearest `cap` of them, for the street life (wasm/accra-sim hawk.rs set_stands,
    /// CROWD_F floats each: key, east, north, foot, three's yaw, how busy, the seller's x and z, pose, how many customers'
    /// places, four of them, how far the seller's feet are over the foot, and each customer's, what each does; then what each
    /// sits on, the seller first: seats.rs). The places are sized with the stand; a key is
    /// the stand's for good (the city's its record's number, a placed one's from its seed)
    pub fn crowd(&self, x: f32, y: f32, r: f32, cap: usize, hour: f32) -> Vec<f32> {
        let list = self.around(x, y, r, cap, hour, |s| {
            // (a beach's tables have nobody who sells at them, only who has come)
            self.people.get(s.recipe).is_some_and(|p| p[3] >= 0.0 || self.recipes[s.recipe].long && p[4] > 0.0 && s.feet & 16 == 0 || p[13..].iter().any(|a| *a > 0.0))
        });
        // (mornings, the lunch hour and the way home are busiest)
        let peak = |at: f32, wide: f32| (1.0 - ((hour - at) / wide).abs()).max(0.0);
        let rush = 0.35 + 0.4 * peak(7.5, 2.0).max(peak(13.0, 1.8)).max(peak(18.5, 3.0));
        let mut out = Vec::with_capacity(list.len() * CROWD_F);
        for s in list {
            let p = &self.people[s.recipe];
            let key = if s.own >= 0 { s.own as u32 } else { 0x80_0000 | (s.seed & 0x7f_ffff) };
            // (a bar and the benches on a beach: the afternoon and, the bars more, the evening)
            let idle = p[13..].iter().any(|a| *a > 0.0);
            let rush = if idle { 0.2 + 0.7 * peak(16.0, 8.0).max(peak(21.5, 5.0)) } else { rush };
            let busy = (rush + (unit(hash(s.seed ^ 311)) - 0.5) * 0.5).clamp(0.05, 1.0);
            // (each on the ground where they stand, not at the stand's own height: the slope, a kerb between them)
            let own = s.flags & 2 != 0;
            let foot = |x: f32, z: f32, bit: u32| {
                let up = if own != (s.feet & bit != 0) { RAISED } else { 0.0 };
                if s.fixed { 0.0 } else { s.ground[0] + up + s.ground[1] * (x * s.cos - z * s.sin) + s.ground[2] * (x * s.sin + z * s.cos) }
            };
            let seller = if self.recipes[s.recipe].level || s.fixed { p[1] * s.size } else { p[1] * s.size + foot(p[0] * s.size, p[2] * s.size, 256) };
            let mut sits = [0.0f32; 20];
            let mut own_at = [p[0] * s.size, p[2] * s.size];
            if p[3] == 1.0 {
                // (a seller's stool is where it stands, turned as it is; they look the way their stand does)
                if let Some(q) = self.seat_of(s, p[0], p[2]) {
                    own_at = [q.x, q.z];
                    sits[..4].copy_from_slice(&q.over(seller));
                }
            }
            let mut at = [0.0f32; 16];
            let mut n = 0;
            for c in 0..(p[4] as usize).min(4) {
                // (dancers only while there is music: src/sound/barMusic.ts keeps the same hours)
                let danced = (4000.0..5000.0).contains(&p[13 + c]) && (3.0..17.0).contains(&hour);
                if s.feet & 16 << c == 0 && !danced {
                    at[12 + n] = p[13 + c];
                    let (mut x, mut z) = (p[5 + c * 2] * s.size, p[6 + c * 2] * s.size);
                    if (1000.0..3000.0).contains(&p[13 + c]) {
                        // (on their own chair, wherever its table's shuffle has put it, and facing as it does)
                        if let Some(q) = self.seat_of(s, p[5 + c * 2], p[6 + c * 2]) {
                            (x, z, at[12 + n]) = (q.x, q.z, (p[13 + c] / 1000.0).floor() * 1000.0 + q.faces);
                            sits[4 + n * 4..8 + n * 4].copy_from_slice(&q.over(foot(x, z, 1 << c)));
                        }
                    }
                    (at[n * 2], at[n * 2 + 1], at[8 + n]) = (x, z, foot(x, z, 1 << c));
                    n += 1;
                }
            }
            out.extend_from_slice(&[key as f32, s.x, s.y, s.z, -s.sin.atan2(s.cos), busy, own_at[0], own_at[1], p[3], n as f32]);
            out.extend_from_slice(&at[..8]);
            out.push(seller);
            out.extend_from_slice(&at[8..]);
            out.extend_from_slice(&sits);
        }
        out
    }

    pub fn count(&self, mesh: usize) -> u32 {
        (self.insts[mesh].len() / 4) as u32
    }
    /// how many of them, the first, are in the picture; the others only throw a shadow into it
    pub fn seen(&self, mesh: usize) -> u32 {
        self.seen.get(mesh).copied().unwrap_or(0)
    }
    pub fn mats_ptr(&self, mesh: usize) -> *const f32 {
        self.mats[mesh].as_ptr()
    }
    pub fn insts_ptr(&self, mesh: usize) -> *const f32 {
        self.insts[mesh].as_ptr()
    }
    /// the light of the lamps over each, one float (barlight.rs)
    pub fn lits_ptr(&self, mesh: usize) -> *const f32 {
        self.lits[mesh].as_ptr()
    }
    /// stands at a level at the last refresh
    pub fn at_level(&self, level: usize) -> u32 {
        self.shown[level]
    }
    pub fn total(&self) -> u32 {
        (self.grids[0].stands.len() + self.grids[1].stands.len()) as u32
    }
}

impl Trade {
    /// the stands open within `r` of a place that `want` takes, the nearest `cap` of them
    fn around(&self, x: f32, y: f32, r: f32, cap: usize, hour: f32, want: impl Fn(&Stand) -> bool) -> Vec<&Stand> {
        let cell = |v: f32| (v / CELL).floor() as i32;
        let mut list: Vec<(f32, &Stand)> = Vec::new();
        for g in &self.grids {
            for gx in cell(x - r)..=cell(x + r) {
                for gy in cell(y - r)..=cell(y + r) {
                    for s in g.cells.get(&(gx, gy)).map_or(&[][..], |v| v).iter().map(|&i| &g.stands[i as usize]) {
                        let d = (s.x - x).powi(2) + (s.y - y).powi(2);
                        if d < r * r && s.z.is_finite() && !s.down && want(s) && (s.flags & 1 != 0 || open(&self.recipes[s.recipe], hour, s.seed)) {
                            list.push((d, s));
                        }
                    }
                }
            }
        }
        if list.len() > cap {
            list.select_nth_unstable_by(cap, |a, b| a.0.total_cmp(&b.0));
            list.truncate(cap);
        }
        // (the nearest first: the simulation gives its people out in this order, accra-sim hawk.rs set_stands)
        list.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        list.into_iter().map(|q| q.1).collect()
    }
}

/// how many bytes the city's file gives a stand's kind: TRD2 one (the lower seven bits: 128 kinds), TRD3 two (fifteen). The
/// top bit of either: it stands on a raised footway
fn wide(b: &[u8]) -> Option<usize> {
    match b.get(..4)? {
        b"TRD2" => Some(1),
        b"TRD3" => Some(2),
        _ => None,
    }
}

fn unpack(b: &[u8]) -> Option<Vec<f32>> {
    let u32_at = |o: usize| Some(u32::from_le_bytes(b.get(o..o + 4)?.try_into().ok()?) as usize);
    let u16_at = |o: usize| u16::from_le_bytes([b[o], b[o + 1]]);
    let wide = wide(b)?;
    let (n, cells) = (u32_at(4)?, u32_at(8)?);
    let at = 12 + cells * 8;
    if b.len() < at + n * (8 + wide) {
        return None;
    }
    let (ys, kinds) = (at + n * 2, at + n * 4);
    let heads = kinds + n * wide;
    let worn = heads + n;
    let mut out = vec![0.0; n * REC];
    for c in 0..cells {
        let o = 12 + c * 8;
        let (cx, cy) = (u16_at(o) as i16 as f64 * 500.0, u16_at(o + 2) as i16 as f64 * 500.0);
        let end = if c + 1 < cells { u32_at(o + 12)? } else { n };
        for i in u32_at(o + 4)?..end.min(n) {
            let r = &mut out[i * REC..(i + 1) * REC];
            let (qx, qy) = (u16_at(at + i * 2), u16_at(ys + i * 2));
            let (kind, raised) = if wide == 2 { let k = u16_at(kinds + i * 2); (k & 0x7fff, k >> 15) } else { ((b[kinds + i] & 127) as u16, (b[kinds + i] >> 7) as u16) };
            r[0] = kind as f32;
            r[12] = raised as f32 * 2.0;
            r[1] = (cx + qx as f64 / 128.0) as f32;
            r[2] = (cy + qy as f64 / 128.0) as f32;
            r[3] = f32::NAN;
            r[4] = b[heads + i] as f32 * (std::f32::consts::TAU / 256.0);
            // (its look follows its place: a stand taken out of the list leaves the others as they were)
            r[5] = (hash(qx as u32 | (qy as u32) << 16 ^ hash(u16_at(o) as u32 | (u16_at(o + 2) as u32) << 16)) & 0xff_ffff) as f32;
            r[10] = (b[worn + i] & 15) as f32 / 15.0;
            r[11] = (b[worn + i] >> 4) as f32 / 15.0;
            r[13] = u16_at(worn + n + i * 2) as f32;
        }
    }
    Some(out)
}

/// whether a recipe's stand is out at an hour: its own opening and closing, each up to 40 minutes early or late by its seed
fn open(r: &Recipe, hour: f32, seed: u32) -> bool {
    if r.open == r.close {
        return true;
    }
    let late = (unit(hash(seed ^ 77)) - 0.5) * 1.33;
    let (a, b) = (r.open + late, r.close + late);
    // (past midnight: 18 to 26)
    (hour >= a && hour < b) || (hour + 24.0 >= a && hour + 24.0 < b)
}

/// a piece's matrix (three's axes, column by column): sized, tilted about its own x then z, turned, set at its place in
/// the stand, the stand turned and sized, and its height run with the ground's slope
fn frame(s: &Stand, at: [f32; 3], turn: f32, tilt: [f32; 2], scale: [f32; 3]) -> [f32; 16] {
    let (st, ct) = turn.sin_cos();
    let (sa, ca) = if tilt[0] != 0.0 { tilt[0].sin_cos() } else { (0.0, 1.0) };
    let (sb, cb) = if tilt[1] != 0.0 { tilt[1].sin_cos() } else { (0.0, 1.0) };
    // the piece's own axes after the tilts: Rx(a) then Rz(b)
    let ax = [[cb, sb, 0.0], [-sb * ca, cb * ca, sa], [sb * sa, -cb * sa, ca]];
    // (the front, -z, to the heading: turned by -h about y)
    let (c0, s0) = (s.cos, -s.sin);
    let world = |v: [f32; 3]| {
        let (x, z) = (ct * v[0] + st * v[2], -st * v[0] + ct * v[2]);
        [c0 * x + s0 * z, v[1], -s0 * x + c0 * z]
    };
    let mut m = [0.0; 16];
    for c in 0..3 {
        let k = scale[c] * s.size;
        let w = world(ax[c]);
        m[c * 4] = w[0] * k;
        m[c * 4 + 2] = w[2] * k;
        m[c * 4 + 1] = w[1] * k + s.sx * m[c * 4] + s.sz * m[c * 4 + 2];
    }
    let (ox, oz) = ((c0 * at[0] + s0 * at[2]) * s.size, (-s0 * at[0] + c0 * at[2]) * s.size);
    m[12] = s.x + ox;
    m[13] = s.z + at[1] * s.size + s.sx * ox + s.sz * oz;
    m[14] = -s.y + oz;
    m[15] = 1.0;
    m
}

/// how far along a ray meets a box in the frame of a matrix (its columns taken as square: a stand's slope is slight)
fn hit(m: &[f32; 16], b: &[f32; 6], o: [f32; 3], d: [f32; 3]) -> Option<f32> {
    let p = [o[0] - m[12], o[1] - m[13], o[2] - m[14]];
    let (mut t0, mut t1) = (0.0f32, f32::INFINITY);
    for a in 0..3 {
        let c = &m[a * 4..a * 4 + 3];
        let l2 = c[0] * c[0] + c[1] * c[1] + c[2] * c[2];
        let q = (p[0] * c[0] + p[1] * c[1] + p[2] * c[2]) / l2 - b[a];
        let v = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / l2;
        let h = b[a + 3] / 2.0;
        if v.abs() < 1e-9 {
            if q.abs() > h {
                return None;
            }
            continue;
        }
        let (u, w) = ((-h - q) / v, (h - q) / v);
        t0 = t0.max(u.min(w));
        t1 = t1.min(u.max(w));
    }
    (t0 <= t1).then_some(t0)
}

/// the view as src/render/viewCull.ts packs it (the same test as wasm/accra-bins and accra-gen balcony_select.rs)
#[derive(Clone, Default)]
struct View {
    on: bool,
    /// how much wider than the camera's it is on every side (radians)
    margin: f32,
    c: [f32; 3],
    sx: f32,
    sz: f32,
    sun: bool,
    near_keep: f32,
    shadow_max: f32,
    pl: [f32; 24],
}
impl View {
    fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..33]);
        View { on: v[0] > 0.0, margin: v[0].to_radians(), c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }
    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r)
    }
    /// a ball at `p` from the eye (three's axes) in the view the eye has from where it is now: past the four sides alone, which
    /// meet in it, so they go with it. (`sees` has them where the view was last chosen, and `keeps` lets by all that is near)
    fn ahead(&self, p: [f32; 3], r: f32) -> bool {
        !self.on || self.pl[..16].chunks_exact(4).all(|q| q[0] * p[0] + q[1] * p[1] + q[2] * p[2] >= -r)
    }
    /// how large things are seen in it, beside a view 50 degrees high: the drinks' meshes are told for one (rings.py)
    fn size(&self) -> f32 {
        if !self.on {
            return 1.0;
        }
        // (between its lower and its upper side, less the margin)
        let half = (-(0..3).map(|k| self.pl[8 + k] * self.pl[12 + k]).sum::<f32>()).clamp(-1.0, 1.0).acos() * 0.5 - self.margin;
        (0.466_31 / half.max(0.1).tan()).clamp(0.5, 3.0)
    }
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        if !self.on {
            return true;
        }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) {
            return true;
        }
        if h <= 0.0 || !self.sun {
            return false;
        }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let len = ox.hypot(oz);
        if len > self.shadow_max {
            ox *= self.shadow_max / len;
            oz *= self.shadow_max / len;
        }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + len.min(self.shadow_max) / 2.0 + h / 2.0)
    }
}

#[allow(dead_code)]
const _: () = assert!(FAR_BOX == 0);

/// all of a recipe's solid boxes (7 floats each: the recipe, its middle and size) in one: its middle, half its size
fn round_all(boxes: &[f32], recipe: f32) -> [f32; 6] {
    let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
    for b in boxes.chunks_exact(7).filter(|b| b[0] == recipe) {
        for k in 0..3 {
            lo[k] = lo[k].min(b[1 + k] - b[4 + k] * 0.5);
            hi[k] = hi[k].max(b[1 + k] + b[4 + k] * 0.5);
        }
    }
    if lo[0] > hi[0] {
        return [0.0; 6];
    }
    std::array::from_fn(|k| if k < 3 { (lo[k] + hi[k]) * 0.5 } else { (hi[k - 3] - lo[k - 3]) * 0.5 })
}

/// a place in a stand's frame (x right, z back) as metres east and north of its foot
fn turned(heading: f32, size: f32, x: f32, z: f32) -> (f32, f32) {
    let (sin, cos) = heading.sin_cos();
    ((cos * x - sin * z) * size, (-cos * z - sin * x) * size)
}

/// a stand's solid box as the game's collision takes it (wasm/accra-phys statics.rs PRIM_REC, in the city's metres)
#[allow(clippy::too_many_arguments)]
fn solid_row(out: &mut Vec<f32>, q: &[f32; 6], x: f32, y: f32, foot: f32, heading: f32, k: f32, recipe: usize, last: [f32; 3]) {
    let (dx, dy) = turned(heading, k, q[0], q[2]);
    // (its heading is clockwise from north, the box's turn counterclockwise)
    out.extend_from_slice(&[0.0, x + dx, y + dy, foot + q[1] * k, q[3] * k, q[5] * k, q[4] * k, -heading, STAND, recipe as f32, heading, last[0], last[1], last[2]]);
}

#[cfg(test)]
mod tests {
    use super::*;

    const N: f32 = f32::NAN;
    /// meshes: 0 far box, 1 far cone, 2 a table, 3 a glass box's frame, 4 its glass, 5 and 6 two stools, 7 the mid mesh.
    /// One recipe: a table, the glass box (from half full), one of two stools; open 7 to 19
    fn kit() -> Trade {
        kit_with(0.)
    }
    /// (`own`: the second recipe's one piece; 5: nothing of its own, as a row of bottles)
    fn kit_with(own: f32) -> Trade {
        let mut r = vec![0.0f32; RECIPE * 2];
        r[..23].copy_from_slice(&[0., 4., 4., 1., 0., 2., 2., 1., 0., 0., 1.6, 2.4, 7., 7., 19., -1., 0., 0., 0.5, 0., 1.4, 1., 1.]);
        // (a second that shuts into the first's far boxes alone, and is level)
        r[RECIPE..RECIPE + 23].copy_from_slice(&[own, 1., 4., 1., 0., 2., 2., 1., 0., 0., 1.6, 2.4, 7., 8., 18., 0., 1., 0., 0.5, 0., 1.4, 1., 1.]);
        let p = |mesh: f32, clear: f32, at: [f32; 3], stock: f32, g: [f32; 3]| [mesh, clear, at[0], at[1], at[2], 0., 0., 0., 1., 1., 1., stock, 1., 0., 0., g[0], g[1], g[2], 0., 0.];
        let pieces = [p(2., -1., [0.; 3], 0., [0., 0., 1.]), p(3., 4., [0.3, 0.75, -0.1], 0.5, [0., 0., 1.]), p(5., -1., [0.5, 0., 0.6], 0., [1., 0., 2.]),
            p(6., -1., [0.5, 0., 0.6], 0., [1., 1., 2.]), p(0., -1., [0., 0.5, 0.], 0., [0., 0., 1.]), p(-1., -1., [0.; 3], 0., [0., 0., 1.])]
        .concat();
        let mut c = vec![0x11 as f32, 0x22 as f32, 0x33 as f32];
        c.extend([-1.0; 18]);
        // (the stools in the stand's B)
        c[3 + 6] = -3.0;
        c[3 + 9] = -3.0;
        Trade::new(8, &r, &pieces, &c)
    }
    fn rec(recipe: f32, x: f32, y: f32, z: f32, head: f32, stock: f32) -> [f32; REC] {
        [recipe, x, y, z, head, 5., 0., 0., 0., 0., stock, 0.5, 0., 0.]
    }
    fn counts(t: &Trade) -> Vec<u32> {
        (0..8).map(|k| t.count(k)).collect()
    }
    const ALL: [f32; 33] = [0.0; 33];

    #[test]
    fn a_stand_is_its_pieces_near_one_mesh_mid_and_boxes_far() {
        let mut t = kit();
        t.set_placed(&[rec(0., 10., 0., 0., 0., 1.), rec(0., 60., 0., 0., 0., 1.), rec(0., 200., 0., 0., 0., 1.), rec(0., 900., 0., 0., 0., 1.)].concat());
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        let c = counts(&t);
        assert_eq!((c[2], c[3], c[4], c[5] + c[6]), (1, 1, 1, 1), "near: the table, the box and its glass, one of the stools");
        assert_eq!(c[7], 2, "the middle one, and the near one for its shadow");
        assert_eq!(t.insts[7].iter().skip(3).step_by(4).filter(|w| **w as u32 & 4096 != 0).count(), 1);
        assert_eq!(c[0], 1, "far: its box");
        assert_eq!([t.at_level(0), t.at_level(1), t.at_level(2)], [1, 1, 1]);
        // less than half full: no glass box; and shut at night, gone
        t.set_placed(&rec(0., 10., 0., 0., 0., 0.4));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!((t.count(2), t.count(3), t.count(4)), (1, 0, 0));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 23.);
        assert_eq!(counts(&t).iter().sum::<u32>(), 0);
    }

    #[test]
    fn at_arms_reach_a_piece_is_its_close_meshes() {
        let mut t = kit();
        t.set_close(6., 10, &[3, 4, 8, 9, 2, 4, 1, 1]);
        for (x, close) in [(6.0, true), (20.0, false)] {
            t.set_placed(&rec(0., x, 0., 0., 0., 1.));
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            let n = |k| t.count(k);
            assert_eq!((n(2), n(3), n(4), n(8), n(9)), if close { (1, 0, 0, 1, 1) } else { (1, 1, 1, 0, 0) });
            assert!((t.closest() - (x * x + 1.6f32 * 1.6).sqrt() + 1.6).abs() < 0.01);
        }
        // how cold: what its flags say, whatever its seed
        for want in 0..4u32 {
            let mut r = rec(0., 6., 0., 0., 0., 1.);
            r[12] = ((want + 1) << 2) as f32;
            t.set_placed(&r);
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            assert_eq!(t.insts[9][3] as u32 >> 13 & 3, want);
        }
    }

    /// the table a set of three bottles (two of a group, one leaning back 30 degrees) and a lump of ice, its painted faces mesh 8
    fn with_drinks(reach: f32, most: usize) -> Trade {
        let mut t = kit();
        t.mats.resize(9, Vec::new());
        t.insts.resize(9, Vec::new());
        t.lits.resize(9, Vec::new());
        t.pieces[0].set = 1;
        let place = |l: f32, x: f32, lean: f32, group: f32, cold: f32| [l, x, 0.75, 0., 0., 0., 0., lean, 0., 0.5, 0.5, cold, 1., group, 1., 1.];
        let mut ice = place(-1., 0.3, 0., 0., 0.);
        (ice[9], ice[10]) = (0.01, 0.02);
        t.set_drinks(&[0., 4., 0.4, 8., 1., 0., 0., 0.], &[place(0., -0.1, 0., 1., -1.), place(0., 0.1, 0., 1., -2.), place(1., 0.2, 30f32.to_radians(), 0., 0.6), ice].concat(), &[0., 5., 5., 1.], &[3, 4, 5, 6, 7, 9]);
        // (seen through nearer than 10 m; with its cap off each mesh is good from 3, 6, 12, 16 and 40 m, with it on from 1, 2 and so on)
        t.set_drink_reach(reach, most, 10., 1., &[2, 8, 8, 8, 8, 8, 0, 0, 0, 8, 8, 8], 5., 10, 12.);
        t.set_drink_needs(&[0.2, 0.1, 1., 2., 3., 4., 5., 0.1, 3., 6., 12., 16., 40., 0.1, 1., 2., 3., 4., 5.].repeat(10));
        t
    }
    /// how many of the lists have any, and how many: the bottles' (which, how many), the ice near and further, the feet
    fn dealt(t: &Trade) -> (Vec<(usize, u32)>, [u32; 2], u32) {
        ((0..12).map(|k| (k, t.drinks_count(k))).filter(|l| l.1 > 0).collect(), [t.drinks_count(12), t.drinks_count(13)], t.drinks_count(17))
    }
    /// viewCull.pack's numbers for an eye 1.6 m over the middle that looks along a heading, 50 degrees high and 80 wide, 10 more all round
    fn looking(h: f32) -> [f32; 33] {
        let (f, r, u) = ([h.sin(), 0., -h.cos()], [h.cos(), 0., h.sin()], [0., 1., 0.]);
        let side = |v: [f32; 3], k: f32, a: f32| -> [f32; 4] {
            let n: [f32; 3] = std::array::from_fn(|i| f[i] * a.sin() - k * v[i] * a.cos());
            [n[0], n[1], n[2], -n[1] * 1.6]
        };
        let (w, t) = (50f32.to_radians(), 35f32.to_radians());
        let mut v = [0.; 33];
        v[..9].copy_from_slice(&[10., 0., 1.6, 0., 0., 0., 0., 30., 120.]);
        for (k, p) in [side(r, 1., w), side(r, -1., w), side(u, -1., t), side(u, 1., t), [-f[0], 0., -f[2], 1000.], [f[0], 0., f[2], 0.]].iter().enumerate() {
            v[9 + k * 4..13 + k * 4].copy_from_slice(p);
        }
        v
    }

    #[test]
    fn which_drinks_hangs_on_six_bits_of_the_seed() {
        // (the painted faces are told those six alone, src/render/trade.ts SEEN_GLSL: the same drinks by whatever else is its own)
        let mut t = with_drinks(20., 100);
        let mut held = |seed: u32| -> (Vec<f32>, Vec<f32>) {
            let mut s = t.stand(&rec(0., 0., 0., 0., 0., 1.), -1).unwrap();
            s.seed = seed;
            let m = frame(&s, [0.; 3], 0., [0.; 2], [1.; 3]);
            t.drinks.clear();
            t.drinks.lay(0, &m, &s, 3, false, [0.; 3], None);
            t.drinks.bottles().chunks_exact(BOTTLE).map(|q| (q[3], q[10])).unzip()
        };
        let all: Vec<_> = (0..64).map(&mut held).collect();
        for k in 0..64 {
            for high in [0x5a5a_5a40, 0xffff_ffc0] {
                let (rows, own) = held(high | k);
                assert_eq!(rows, all[k as usize].0);
                assert_ne!(own, all[k as usize].1);
            }
        }
        // (its list has five: all of them are somebody's)
        let mut first: Vec<u32> = all.iter().map(|a| a.0[0] as u32).collect();
        first.sort_unstable();
        first.dedup();
        assert_eq!(first, [3, 4, 5, 6, 7]);
        // and a load's `look` is those six
        for k in [0, 7, 63] {
            let (a, b) = (t.carried_drinks(0, k, 1), t.carried_drinks(0, k + 64, 1));
            assert!(a.chunks_exact(BOTTLE).zip(b.chunks_exact(BOTTLE)).all(|(a, b)| a[3] == b[3]) && a.len() == 3 * BOTTLE);
        }
    }

    #[test]
    fn a_drink_is_told_what_is_behind_it() {
        // a set of one drink with its cap off: in the open, under a roof, before a pale wall, before its place's own
        let mut t = with_drinks(20., 100);
        let set = |roof: f32| [0., 1., 0.4, -1., roof, 0., 0., 0.];
        t.set_drinks(&[set(0.), set(1.), set(2.), set(3.)].concat(), &[0., 0., 0.75, 0., 0., 0., 0., 0., 0., 0.5, 0.5, 0., 1., 0., 1., 1.], &[0., 1.], &[3]);
        assert_eq!([0, 1, 2, 3].map(|k| t.carried_drinks(k, 0, 0)[11]), [1., 3., 19., 35.]);
    }

    #[test]
    fn a_bottle_in_a_fridge_is_told_where_it_stands_in_it() {
        // three on its shelf, their caps on: by the left lamp, in the middle, and behind that one. The stand looks out a quarter turn round
        let mut t = with_drinks(20., 100);
        let place = |x: f32, z: f32| [0., x, 0., z, 0., 0., 0., 0., 0., 0.5, 0.5, 0.4, 0., 0., 1., 0.];
        t.set_drinks(&[0., 3., 0.4, -1., 4., 0., 0., 0.], &[place(-0.24, -0.1), place(0., -0.1), place(0., -0.03)].concat(), &[0., 1.], &[3]);
        let mut s = t.stand(&rec(0., 0., 0., 0., std::f32::consts::FRAC_PI_2, 1.), -1).unwrap();
        s.lit = 9.;
        t.drinks.clear();
        t.drinks.lay(0, &frame(&s, [0.; 3], 0., [0.; 2], [1.; 3]), &s, 0, false, [0.; 3], None);
        let q: Vec<[f32; 5]> = t.drinks.bottles().chunks_exact(BOTTLE).map(|b| {
            let (w, f) = (b[11].floor(), b[11].fract() * 32.);
            [w, f.floor(), (f.fract() - 0.5) * 0.6, b[12], b[9]]
        }).collect();
        // (no roof's other bits, the second line's 8, no shadow under it; the way it looks out in 32nds; how far along; no bar's lamp)
        assert_eq!(q.iter().map(|q| q[0]).collect::<Vec<_>>(), [70., 70., 78.]);
        assert!(q.iter().all(|a| a[1] == q[0][1] && (a[1] == 8. || a[1] == 24.) && a[3] == 0. && a[4] > 0.34 && a[4] <= 0.4), "{q:?}");
        assert!((q[0][2] + 0.24).abs() < 2e-3 && q[1][2].abs() < 2e-3 && q[2][2].abs() < 2e-3, "{q:?}");
    }

    #[test]
    fn with_no_near_level_a_fridges_shelf_has_its_first_line_only() {
        // two in front, both gone where a stand may miss some, and two behind them. All that is there with a near level; without one the
        // first two, that are never gone, and they take the room of two
        let mut t = with_drinks(20., 100);
        let place = |x: f32, z: f32, there: f32| [0., x, 0., z, 0., 0., 0., 0., 0., 0.5, 0.5, 0.4, 0., 0., there, 0.];
        t.set_drinks(&[0., 4., 0.4, -1., 4., 2., 0., 0.], &[place(-0.1, -0.1, 0.), place(0.1, -0.1, 0.), place(-0.1, -0.03, 1.), place(0.1, -0.03, 1.)].concat(), &[0., 1.], &[3]);
        let s = t.stand(&rec(0., 0., 0., 0., 0., 1.), -1).unwrap();
        for (near, held, line) in [(28., 4, 78.), (0., 2, 70.)] {
            t.select(&ALL, 0., 1.6, 0., near, 110., 280., 12.);
            assert_eq!(t.drinks.held(&t.pieces[..1], &s), held);
            t.drinks.clear();
            t.drinks.lay(0, &frame(&s, [0.; 3], 0., [0.; 2], [1.; 3]), &s, 0, false, [0.; 3], None);
            assert_eq!(t.drinks.bottles().chunks_exact(BOTTLE).map(|b| b[11].floor()).collect::<Vec<_>>(), [line; 2]);
        }
    }

    #[test]
    fn a_near_piece_with_drinks_of_its_own_knows_its_number() {
        // (a fridge's third line is part of its mesh and looks its drinks up as the painted ones do: the bits 15 to 21)
        let mut t = kit();
        t.pieces[1].set = 1;
        t.set_placed(&rec(0., 10., 0., 0., 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!([2, 3, 4].map(|k| t.insts[k][3] as u32 >> 15), [0, 1, 1]);
    }

    #[test]
    fn a_bars_rows_of_bottles_leave_the_near_level_to_the_rest() {
        // forty rows, nothing but drinks, in front of ten counters: of these the nearest three stand in their pieces
        let rows: Vec<f32> = (0..40).flat_map(|k| rec(1., 3., k as f32 * 0.1 - 2., 1., 0., 1.)).collect();
        let all = |n: usize| [rows.clone(), (0..n).flat_map(|k| rec(0., 5. + k as f32, 0., 0., 0., 1.)).collect()].concat();
        for (own, light, near) in [(5., true, [2, 3]), (0., false, [0, 0])] {
            let mut t = kit_with(own);
            assert_eq!((t.recipes[0].light, t.recipes[1].light), (false, light));
            t.set_near_cap(3);
            for (n, near) in [2, 10].into_iter().zip(near) {
                t.set_placed(&all(n));
                t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
                // (the glass box is the counters' alone)
                assert_eq!(t.count(3), near, "{n} counters, rows of piece {own}");
            }
        }
    }

    #[test]
    fn a_bucket_of_nothing_but_ice_has_its_lumps() {
        let mut t = with_drinks(20., 100);
        let mut ice = [0f32; 16];
        (ice[0], ice[2], ice[9], ice[10], ice[14], ice[15]) = (-1., 0.75, 0.01, 0.02, 1., 1.);
        t.set_drinks(&[0., 2., 0.1, -1., 1., 0., 0., 0.], &[ice, ice].concat(), &[0., 1.], &[3]);
        t.set_placed(&rec(0., 3., 0., 0., 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!(dealt(&t), (vec![], [0, 2], 0));
        t.deal_drinks(2., 1., 0.);
        assert_eq!(dealt(&t), (vec![], [2, 0], 0));
    }

    #[test]
    fn a_near_stands_drinks_are_drawn_one_by_one() {
        let mut t = with_drinks(20., 100);
        t.set_placed(&rec(0., 4.6, 0., 0., std::f32::consts::FRAC_PI_2, 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        let n = |t: &Trade| dealt(t).0.iter().map(|l| l.1).sum::<u32>();
        assert_eq!(dealt(&t), (vec![(1, 3)], [0, 1], 3), "on the second mesh, the ice, and what they do to the table");
        assert_eq!(t.count(8), 0, "none painted");
        let b = &t.drinks.out[1];
        // (nearest first; the group's two hold the same drink, the third its own list's)
        let of = |row: f32| b.chunks_exact(BOTTLE).filter(|q| q[3] == row).count();
        assert_eq!(of(9.), 1);
        assert!((3..8).any(|r| of(r as f32) == 2));
        // its front to the east: the piece's +x is the world's south, and the third leans to its back, the west
        let q = b.chunks_exact(BOTTLE).find(|q| q[3] == 9.).unwrap();
        assert!((q[0] - 4.6).abs() < 1e-5 && (q[1] - 0.75).abs() < 1e-5 && (q[2] - 0.2).abs() < 1e-5, "{q:?}");
        let (x, y, z, w) = (q[4], q[5], q[6], q[7]);
        let up = [2. * (x * y - w * z), 1. - 2. * (x * x + z * z), 2. * (y * z + w * x)];
        assert!((up[0] + 0.5).abs() < 1e-4 && (up[1] - 0.866).abs() < 1e-3 && up[2].abs() < 1e-4, "{up:?}");
        // half full, cap off and under a roof that looks out to the east (a quarter turn), its cold its own; a shelf's keeps dry
        // until the record says how cold
        assert!(q[8] == 0.5 && q[11] == 3.25 && q[9] > 0.5 && q[9] <= 0.6);
        assert!(b.chunks_exact(BOTTLE).any(|q| q[3] != 9. && q[9] == 0.));
        // the shadow of its painted ones is folded away with their feet drawn: the middle mesh's third colour under 0
        assert!(t.insts[7][2] < 0.);
        t.set_placed(&rec(0., 17., 0., 0., 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!(dealt(&t), (vec![(6 + 4, 3)], [0, 0], 0), "plain, the last mesh but one");
        assert!(t.insts[7][2] >= 0. && t.count(8) == 0);
        // past their reach, and past the cap, they are painted; and with no near level the middle mesh keeps its own
        t.set_placed(&rec(0., 24., 0., 0., 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!((n(&t), t.count(8)), (0, 1));
        assert!(t.stands_step() < 4.);
        let mut t = with_drinks(20., 4);
        t.set_placed(&[rec(0., 4., 0., 0., 0., 1.), rec(0., 9., 0., 0., 0., 1.)].concat());
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!((n(&t), t.count(8)), (3, 1));
        t.select(&ALL, 0., 1.6, 0., 0., 110., 280., 12.);
        assert_eq!((n(&t), t.count(8), t.count(7), t.seen(7)), (3, 0, 2, 2));
        assert!(t.insts[7][2] < 0. && t.insts[7][6] >= 0.);
        // a list that is full spills into the next
        let mut t = with_drinks(20., 100);
        t.set_placed(&rec(0., 1.5, 0., 0., 0., 1.));
        t.select(&ALL, 0., 0.8, 0., 28., 110., 280., 12.);
        assert_eq!(dealt(&t).0, [(0, 2), (1, 1)]);
        // the same stand holds the same drinks each time
        let was = t.drinks.out[0].clone();
        t.select(&ALL, 0., 0.8, 0., 28., 110., 280., 12.);
        assert_eq!(was, t.drinks.out[0]);
        assert_eq!(t.carried_drinks(0, 7, 2).len(), 3 * BOTTLE);
    }

    #[test]
    fn what_is_beside_or_behind_the_eye_throws_its_shadow_and_is_not_drawn() {
        assert!((View::of(&looking(0.)).size() - 1.).abs() < 1e-3);
        let mut t = with_drinks(20., 100);
        // 8 m to the north, and 60 m; and one 25 m to the south, past the near level
        t.set_placed(&[rec(0., 0., 8., 0., 0., 1.), rec(0., 0., 60., 0., 0., 1.), rec(0., 0., -25., 0., 0., 1.)].concat());
        let mut at = |heading: f32| {
            t.select(&looking(heading), 0., 1.6, 0., 20., 110., 280., 12.);
            // (the near one's table; its bottles, and their feet; the middle meshes in the picture, and with those for a shadow alone)
            (t.count(2), dealt(&t).0.iter().map(|l| l.1).sum::<u32>(), t.drinks_count(17), t.seen(7), t.count(7), t.stands_step() <= BESIDE)
        };
        // (the one behind is left out though its level is the middle one: soon asked about again)
        assert_eq!(at(0.), (1, 3, 3, 1, 3, true));
        assert_eq!(at(std::f32::consts::PI), (0, 0, 0, 1, 2, true));
        assert_eq!(at(std::f32::consts::FRAC_PI_2), (0, 0, 0, 0, 2, true));
        // (at the edge of the wider view it is drawn, before it comes into the camera's own)
        assert_eq!(at(45f32.to_radians()).0, 1);
        // the ones that throw a shadow alone come last: each instance has its own matrix still
        t.select(&looking(0.), 0., 1.6, 0., 20., 110., 280., 12.);
        assert_eq!(t.mats[7].chunks_exact(16).map(|m| -m[14]).collect::<Vec<_>>()[0], 60.);
        assert_eq!(t.insts[7].chunks_exact(4).map(|i| i[3] as u32 >> 12 & 1).sum::<u32>(), 1);
        // one past the near level but close by, to the side: left out like a near one, and asked about again as soon
        t.set_placed(&[rec(0., 25., 0., 0., 0., 1.)].concat());
        t.select(&looking(0.), 0., 1.6, 0., 20., 110., 280., 12.);
        assert_eq!((t.count(7), t.seen(7), t.stands_step() <= BESIDE), (1, 0, true));
        t.select(&looking(std::f32::consts::FRAC_PI_2), 0., 1.6, 0., 20., 110., 280., 12.);
        assert_eq!((t.count(7), t.seen(7)), (1, 1));
    }

    #[test]
    fn a_step_nearer_deals_the_drinks_again() {
        let mut t = with_drinks(20., 100);
        t.set_placed(&rec(0., 0., 8., 0., 0., 1.));
        let from = |t: &mut Trade, y: f32, laid: bool| {
            if laid { t.select(&ALL, 0., 1.6, -y, 28., 110., 280., 12.) } else { t.deal_drinks(0., 1.6, -y) }
            (dealt(t), t.drinks.out.concat(), t.drinks_step(), t.drinks_nearest())
        };
        let far = from(&mut t, 0., true);
        assert_eq!(far.0, (vec![(2, 3)], [0, 0], 3));
        for y in [4., 7.6, 12.] {
            let (a, b) = (from(&mut t, y, false), from(&mut t, y, true));
            assert!(a.0.1 == b.0.1 || y == 4., "{a:?} {b:?}");
            assert_eq!((a.0.0, a.1, a.2, a.3), (b.0.0, b.1, b.2, b.3));
        }
        assert_eq!(from(&mut t, 0., true).1, far.1);
        // (its step is a fifth of the way to the nearest, 1.5 m at most)
        assert!(far.2 == 1.5 && far.3 > 7.9);
        let near = from(&mut t, 7., false);
        assert!((near.2 - near.3 * 0.2).abs() < 1e-5 && near.3 < 1.5, "{near:?}");
    }

    #[test]
    fn a_fridge_shows_its_drinks_through_its_door_alone() {
        let mut t = with_drinks(20., 100);
        let place = |x: f32, z: f32| [0., x, 1., z, 0., 0., 0., 0., 0., 0.5, 0.5, 0.4, 0., 0., 1., 0.];
        t.set_drinks(&[0., 3., 0.4, -1., 4., 2., 0., 0.], &[place(-0.1, -0.1), place(0.1, -0.1), place(0.1, -0.03)].concat(), &[0., 1.], &[3]);
        // its door to the north: 1.5 m before it the two in front, and the one behind them on the next mesh; from the back, and from beside
        for (y, seen) in [(-1.5, vec![(1, 2), (2, 1)]), (1.5, vec![])] {
            t.set_placed(&rec(0., 0., y, 0.4, 0., 1.));
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            assert_eq!(dealt(&t).0, seen);
        }
        t.set_placed(&rec(0., 1.5, 0.8, 0.4, 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!(dealt(&t).0, []);
    }

    #[test]
    fn drinks_stand_where_the_mesh_that_is_drawn_has_their_tray() {
        let mut t = with_drinks(20., 100);
        (t.pieces[0].jit, t.pieces[0].jit_turn) = (0.05, 0.6);
        t.set_placed(&rec(0., 4.6, 0., 0., 0., 1.));
        let mut third = |near: f32| {
            t.select(&ALL, 0., 1.6, 0., near, 110., 280., 12.);
            let q = t.drinks.out.iter().flat_map(|o| o.chunks_exact(BOTTLE)).find(|q| q[3] == 9.).unwrap();
            (q[0] - 4.6, q[2])
        };
        // the middle mesh: the third bottle 0.2 m along its piece, to the millimetre; the pieces: moved and turned with theirs
        let (x, z) = third(0.);
        assert!((x - 0.2).abs() < 1e-5 && z.abs() < 1e-5, "{x} {z}");
        let (x, z) = third(28.);
        assert!((x - 0.2).hypot(z) > 0.01, "{x} {z}");
    }

    #[test]
    fn a_table_without_drinks_takes_no_room_and_is_not_waited_for() {
        let at = |t: &Trade, seed: f32, x: f32| {
            let mut r = rec(0., x, 0., 0., 0., 1.);
            r[5] = seed;
            (r, has(&t.pieces[0], &t.stand(&r, -1).unwrap(), 0))
        };
        let mut t = with_drinks(20., 4);
        t.pieces[0].chance = 0.35;
        let seed = |t: &Trade, with: bool| (0..99).map(|k| k as f32).find(|k| at(t, *k, 0.).1 == with).unwrap();
        let (bare, laid) = (seed(&t, false), seed(&t, true));
        // room for four: the empty table in front takes none of it, so the one behind has its three
        t.set_placed(&[at(&t, bare, 4.).0, at(&t, laid, 9.).0].concat());
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        let n = |t: &Trade| ((0..12).map(|k| t.drinks_count(k)).sum::<u32>(), t.count(8));
        assert_eq!(n(&t), (3, 0));
        // (one that has them, in front of another: the second's are painted, as before)
        t.set_placed(&[at(&t, laid, 4.).0, at(&t, laid, 9.).0].concat());
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!(n(&t), (3, 1));
        // just past their reach: the lists are made again within two metres for the one, not for the other
        let mut step = |seed: f32| {
            t.set_placed(&at(&t, seed, 23.).0);
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            t.stands_step()
        };
        assert!(step(laid) < 4. && step(bare) > 1e6);
    }

    #[test]
    fn what_stands_under_a_lamp_has_its_light_in_every_form() {
        let bulb = [2., 2.5, 0., 6.4, 276., 0.8, 0., 0., 0., -1., 1.];
        // (the lamps told before the stands and after them, a height that is the record's own and one that is asked for)
        for (first, z) in [(true, 0.), (false, 0.), (true, f32::NAN), (false, f32::NAN)] {
            let mut t = with_drinks(20., 100);
            if first {
                t.set_bar_lamps(&bulb);
            }
            t.set_placed(&[rec(0., 4., 0., z, 0., 1.), rec(0., 12., 0., z, 0., 1.)].concat());
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            t.grounded();
            if !first {
                t.set_bar_lamps(&bulb);
            }
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            let far = |m: usize, i: usize| t.mats[m][i * 16 + 12] > 8.;
            let mut seen = 0;
            for m in 0..9 {
                assert_eq!(t.lits[m].len(), t.count(m) as usize);
                for (i, l) in t.lits[m].iter().enumerate() {
                    seen += 1;
                    assert_eq!(*l == 0., far(m, i), "mesh {m}: {l}");
                }
            }
            let lit: Vec<_> = t.drinks.out.iter().flat_map(|o| o.chunks_exact(BOTTLE)).chain(t.drinks.ice.iter().flat_map(|o| o.chunks_exact(BOTTLE))).map(|q| (q[0] > 8., q[12])).collect();
            // (three bottles each, and the near one's ice: the other is past its reach)
            assert!(seen > 3 && lit.len() == 7 && lit.iter().all(|(far, l)| (*l == 0.) == *far), "{seen} {lit:?}");
            // (moved off with its lamps)
            t.set_bar_lamps(&[]);
            t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
            assert!(t.lits.iter().flatten().all(|l| *l == 0.));
        }
    }

    #[test]
    fn its_front_looks_along_its_heading() {
        let mut t = kit();
        // heading east: the glass box (0.1 m to the front, 0.3 m to its right as it looks out... x) ends east and south or north of it by a turn, never a mirror
        t.set_placed(&rec(0., 10., 20., 3., std::f32::consts::FRAC_PI_2, 1.));
        t.select(&ALL, 10., 4., -20., 28., 110., 280., 12.);
        let m = &t.mats[3][..16];
        // local (0.3, 0.75, -0.1): the front (-z) to the east (+x); local x to three's +z (south)
        assert!((m[12] - 10.1).abs() < 1e-5 && (m[13] - 3.75).abs() < 1e-5 && (m[14] - (-20. + 0.3)).abs() < 1e-5, "{m:?}");
        // a turn: the columns' determinant is +1
        let d = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
        assert!((d - 1.).abs() < 1e-5);
    }

    #[test]
    fn the_ground_is_asked_once_and_leaned_on() {
        let mut t = kit();
        t.set_city(&[rec(0., 5., 5., N, 0., 1.), rec(1., 9., 5., N, 0., 1.)].concat());
        t.select(&ALL, 0., 2., 0., 28., 110., 280., 12.);
        assert_eq!((t.asked(), counts(&t).iter().sum::<u32>()), (2, 0));
        assert_eq!(&t.points[..4], &[4., 4., 6., 4.]);
        // the ground rising 5 cm a metre east, 10 cm a metre north
        for i in 0..8 {
            t.heights[i] = 2. + 0.05 * t.points[i * 2] + 0.1 * t.points[i * 2 + 1];
        }
        t.grounded();
        t.select(&ALL, 0., 2., 0., 28., 110., 280., 12.);
        assert_eq!(t.asked(), 0);
        let m = &t.mats[2][..16];
        assert!((m[13] - 2.75).abs() < 1e-5 && (m[1] - 0.05).abs() < 1e-5 && (m[9] + 0.1).abs() < 1e-5, "{m:?}");
        // the level one over its high corner, upright
        let k = &t.mats[2][16..32];
        assert!(k[1] == 0. && k[9] == 0. && k[13] > 2. + 0.05 * 9. + 0.5 + 0.1);
        // an edit elsewhere leaves the ground known; the ground moved asks again
        t.set_edits(&[]);
        t.select(&ALL, 0., 2., 0., 28., 110., 280., 12.);
        assert_eq!(t.asked(), 0);
        t.unground();
        t.select(&ALL, 0., 2., 0., 28., 110., 280., 12.);
        assert_eq!(t.asked(), 2);
    }

    #[test]
    fn the_citys_own_are_edited_and_picked() {
        let mut t = kit();
        t.set_city(&[rec(0., 10., 0., 0., 0., 1.), rec(0., 11.2, 0., 0., 0., 1.)].concat());
        let p = t.pick(0., 0.5, 0., 1., 0., 0., 100.);
        assert!((p[0] - 9.3).abs() < 1e-4 && p[1] == 0.);
        // the first taken out: the second is met
        let mut e = [0.0; EDIT];
        (e[0], e[1]) = (t.find(0., 10.03, 0., N) as f32, 1.);
        t.set_edits(&e);
        assert_eq!((t.total(), t.pick(0., 0.5, 0., 1., 0., 0., 100.)[1]), (1, 1.));
        // moved, painted: where it is now, still known as the city's first
        e[1] = 0.;
        e[2..].copy_from_slice(&rec(0., 5., 0., 0., 0., 1.));
        e[2 + 6] = (0xff8800 + 1) as f32;
        t.set_edits(&e);
        let p = t.pick(0., 0.5, 0., 1., 0., 0., 100.);
        assert_eq!((p[1], p[3]), (0., 5.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        assert_eq!(t.insts[2].iter().step_by(4).filter(|c| **c == 0xff8800 as f32).count(), 1);
        assert_eq!(t.within(9., -1., 10.5, 1.), vec![0], "as the city has it");
        assert_eq!(t.near(0., 0., 50., 99, 12.).len(), 16);
        t.set_edits(&[]);
        assert_eq!(t.pick(0., 0.5, 0., 1., 0., 0., 100.)[3], 10.);
    }

    #[test]
    fn one_of_several_over_one_another_is_found_and_edited() {
        // a bar's boards: a kind at two heights, another between them; the same on the ground a street away
        let mut t = kit();
        t.set_city(&[rec(0., 10., 0., 0.98, 0., 1.), rec(1., 10., 0., 1.38, 0., 1.), rec(0., 10., 0., 1.75, 0., 1.), rec(0., 40., 0., N, 0., 1.)].concat());
        assert_eq!([0.98, 1.75, N].map(|z| t.find(0., 10.01, 0.01, z)), [0, 2, 0]);
        assert_eq!((t.find(1., 10., 0., 1.38), t.find(1., 10., 0., N), t.find(1., 10., 0., 0.98)), (1, 1, -1));
        assert_eq!((t.find(0., 40.1, 0., N), t.find(0., 40.1, 0., 1.0), t.find(0., 40.5, 0., N), t.find(2., 10., 0., 0.98)), (3, -1, -1, -1));
        // two of them changed at once, not in the city's order: the top one out, the middle one moved; the lowest stays
        let mut e = [0.0; 2 * EDIT];
        (e[0], e[1], e[EDIT]) = (2., 1., 1.);
        e[EDIT + 2..].copy_from_slice(&rec(1., 12., 0., 1.38, 0., 1.));
        t.set_edits(&e);
        let mut on: Vec<(i32, f32, f32)> = t.grids[0].stands.iter().map(|s| (s.own, s.x, s.z)).collect();
        on.sort_by(|a, b| a.0.cmp(&b.0));
        assert_eq!(on[..2], [(0, 10., 0.98), (1, 12., 1.38)]);
        assert_eq!((on.len(), on[2].0), (3, 3));
    }

    #[test]
    fn the_middle_mesh_is_told_what_a_stand_is_without() {
        // the glass box (from half full) its slot 3, the two stools 1 and 2; the same pieces as the near form lays
        let mut t = kit();
        (t.pieces[1].slot, t.pieces[2].slot, t.pieces[3].slot) = (3, 1, 2);
        for seed in 0..40 {
            for stock in [0.2, 0.9] {
                let mut r = rec(0., 5., 0., 0., 0., stock);
                r[5] = seed as f32;
                t.set_placed(&r);
                t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
                let (w, c) = (t.insts[7][3] as u32, counts(&t));
                assert_eq!((w >> 13) & 1 == 0, c[5] == 1);
                assert_eq!((w >> 14) & 1 == 0, c[6] == 1);
                assert_eq!((w >> 15) & 1 == 0, c[3] == 1);
                assert_eq!((w >> 12 & 1, w >> 6 & 63, w >> 16), (1, t.grids[1].stands[0].seed & 63, 0));
                assert!(w < 1 << 24);
            }
        }
    }

    #[test]
    fn a_stool_takes_the_colour_it_is_given() {
        let mut t = kit();
        t.set_placed(&rec(0., 5., 0., 0., 0., 1.));
        t.select(&ALL, 0., 1.6, 0., 28., 110., 280., 12.);
        let stool = if t.count(5) > 0 { &t.insts[5] } else { &t.insts[6] };
        assert_eq!(stool[0], 0x33 as f32, "the stand's B in its A");
        assert_eq!(t.insts[2][1], 0x33 as f32);
    }

    #[test]
    fn its_solids_stand_where_it_does() {
        let mut r = rec(1., 100., 50., 4., std::f32::consts::FRAC_PI_2, 1.);
        r[9] = 2.0;
        // a box a metre before its front (-z): facing east, that is east of it
        let mut t = kit();
        t.set_solids(&[0., 9., 9., 9., 9., 9., 9., 1., 0., 0.5, -1., 0.6, 1.0, 0.2]);
        t.set_placed(&r);
        let b = t.placed_solids(&[4.0], 12.);
        assert_eq!(b.len(), 14);
        let near = |i: usize, v: f32| assert!((b[i] - v).abs() < 1e-4, "{i}: {} not {v}", b[i]);
        (near(1, 102.), near(2, 50.), near(3, 5.), near(4, 0.6), near(5, 0.2), near(6, 1.0));
    }

    #[test]
    fn the_cost_is_the_reach_and_not_the_city() {
        // 60,000 stands over 30 km: those looked at are the cells in reach
        let mut t = kit();
        let mut all = Vec::new();
        for i in 0..60_000u32 {
            let h = hash(i);
            all.extend(rec(0., unit(h) * 30_000., unit(hash(h)) * 30_000., 0., 0., 1.));
        }
        t.set_city(&all);
        let n = std::time::Instant::now();
        for _ in 0..200 {
            t.select(&ALL, 15_000., 2., -15_000., 45., 170., 400., 12.);
        }
        println!("{:.1} us a refresh, {} stands in reach", n.elapsed().as_secs_f64() * 1e6 / 200., t.shown.iter().sum::<u32>());
        assert!(t.shown.iter().sum::<u32>() < 100);
    }

    #[test]
    fn the_citys_file_reads_as_it_was_packed() {
        let mut b = b"TRD2".to_vec();
        b.extend(2u32.to_le_bytes());
        b.extend(2u32.to_le_bytes());
        for (x, y, first) in [(-3i16, 2i16, 0u32), (4, -1, 1)] {
            b.extend(x.to_le_bytes());
            b.extend(y.to_le_bytes());
            b.extend(first.to_le_bytes());
        }
        for v in [128u16, 64000, 256, 12800] {
            b.extend(v.to_le_bytes());
        }
        b.extend([7, 3, 64, 128, 15 | 8 << 4, 0, 0x21, 1, 0, 0]);
        let r = unpack(&b).unwrap();
        assert_eq!(r.len(), 2 * REC);
        assert_eq!((r[0], r[1], r[2]), (7.0, -1499.0, 1002.0));
        assert!(r[3].is_nan() && (r[4] - std::f32::consts::FRAC_PI_2).abs() < 1e-5);
        assert_eq!((r[10], r[11], r[13], r[REC + 13]), (1.0, 8.0 / 15.0, 289.0, 0.0));
        assert_eq!((r[REC], r[REC + 1], r[REC + 2]), (3.0, 2500.0, -400.0));
        assert!(r[5] != r[REC + 5]);
        assert!(unpack(&b[..b.len() - 1]).is_none() && unpack(b"nothing").is_none());
        // (the same two with room for more kinds: one past the 128th, and on a raised footway)
        let mut c = b"TRD3".to_vec();
        c.extend(&b[4..36]);
        c.extend(148u16.to_le_bytes());
        c.extend((3u16 | 0x8000).to_le_bytes());
        c.extend(&b[38..]);
        let q = unpack(&c).unwrap();
        assert_eq!((q[0], q[12], q[REC], q[REC + 12]), (148.0, 0.0, 3.0, 2.0));
        assert!((1..REC).filter(|&i| i != 3 && i != 12).all(|i| q[i] == r[i] && q[REC + i] == r[REC + i]));
        assert!(unpack(&c[..c.len() - 1]).is_none());
    }

    #[test]
    fn a_long_one_is_seen_past_the_rest_and_takes_the_files_colours() {
        let mut t = kit();
        t.recipes[0].long = true;
        let mut b = b"TRD2".to_vec();
        for v in [2u32, 1, 0, 0] {
            b.extend(v.to_le_bytes());
        }
        for v in [600u16 * 100, 128, 128, 128] {
            b.extend(v.to_le_bytes());
        }
        b.extend([0, 1, 0, 0, 0xf, 0xf, 0, 0, 0, 0]);
        b.extend(1u32.to_le_bytes());
        for v in [5.0f32, 6.0, 7.0] {
            b.extend(v.to_le_bytes());
        }
        b.extend(b"LOOK");
        for v in [1u32, 0, 0xabcdef + 1, 0, 0x10 + 1] {
            b.extend(v.to_le_bytes());
        }
        b.extend(b"HIGH");
        for v in [1u32, 1, 7.25f32.to_bits()] {
            b.extend(v.to_le_bytes());
        }
        assert_eq!(t.set_city_file(&b), 2);
        assert!(t.city[REC + 3] == 7.25 && t.city[3].is_nan() && t.grids[0].stands[1].fixed);
        assert_eq!(t.stations, [5.0, 6.0, 7.0]);
        assert_eq!(t.grids[0].stands[0].col, [0xabcdef as f32, 0x33 as f32, 0x10 as f32]);
        for reach in [0.0, 800.0] {
            t.set_long(reach);
            for _ in 0..2 {
                t.select(&ALL, 0., 0., 0., 0., 60., 140., 12.);
                t.heights.fill(0.0);
                t.grounded();
            }
            // (the first is 469 m off, the second near by and not a long one)
            assert_eq!(t.shown[2], (reach > 0.0) as u32);
        }
        t.select(&ALL, 460., 0., 0., 0., 60., 140., 12.);
        assert_eq!(t.shown[1], 1);
    }

    /// a shed's lamp goes out with the goods under it, but for a few left on; one with no goods of its own stays lit
    #[test]
    fn an_empty_shed_is_dark() {
        let mut t = kit();
        let mut p = vec![0.0f32; 34];
        p[20] = -1.0;
        t.set_people(&p);
        t.set_lamps(&[0., -1., 0., 0., 2., 0.]);
        let mut all = vec![];
        for k in 0..200 {
            let y = k as f32 * 2.0;
            all.extend(rec(0., 100., y, 5.0, 0., 1.));
            let mut roof = rec(1., 100.3, y, 5.0, 0., 1.);
            (roof[5], roof[12]) = (k as f32, 1.0);
            all.extend(roof);
        }
        let mut alone = rec(1., 300., 0., 5.0, 0., 1.);
        alone[12] = 1.0;
        all.extend(alone);
        t.set_city(&all);
        let lit = |t: &Trade, x: f32, hour: f32| t.lamps(x, 0., 90., 400, hour).len() / 20;
        assert_eq!((lit(&t, 100., 12.), lit(&t, 300., 23.)), (45, 1));
        let night = lit(&t, 100., 23.);
        assert!((3..=18).contains(&night), "{night} of 45 lit");
    }

    /// on a footway with a kerb, on ground that falls: the customer on the footway, the one on the road left out, the seller
    /// on the soil behind
    #[test]
    fn everybody_stands_on_their_own_ground() {
        let mut t = kit();
        t.set_people(&[0., 0., 1., 0., 3., 0., -1., 1., -1., 0., -2., 0., 0., 3000., 0., 1180., 0.]);
        let mut r = rec(0., 100., 50., N, 0., 1.);
        (r[12], r[13]) = (2.0, (256 | 16 << 2) as f32);
        t.set_city(&r);
        t.select(&ALL, 100., 2., -50., 45., 170., 400., 12.);
        assert_eq!(t.asked(), 1);
        // (10 cm a metre up to the north: the four points south-west, south-east, north-west, north-east)
        for (k, v) in [4.9, 4.9, 5.1, 5.1].into_iter().enumerate() {
            t.heights[k] = v;
        }
        t.grounded();
        let c = t.crowd(100., 50., 50., 8, 12.);
        assert_eq!((c.len(), c[9]), (CROWD_F, 2.0));
        assert_eq!(c[25], 0.0);
        let near = |a: f32, b: f32| assert!((a - b).abs() < 1e-3, "{a} is not {b}: {c:?}");
        near(c[3], 5.0 + RAISED);
        near(c[3] + c[18], 4.9);
        near(c[3] + c[19], 5.1 + RAISED);
        near(c[3] + c[20], 5.1 + RAISED);
    }

    #[test]
    fn a_car_knocks_one_over_and_it_stays_down() {
        let mut t = kit();
        t.set_solids(&[0., 0., 0.5, -0.4, 1., 1., 0.4, 0., 0.2, 0.25, 0.1, 0.4, 0.5, 0.1]);
        let mut all = rec(0., 100., 50., N, 0., 1.).to_vec();
        all.extend(rec(0., 103., 50., N, std::f32::consts::FRAC_PI_2, 1.));
        all[12] = 2.0;
        t.set_city(&all);
        // both its boxes as one, a little before its middle (its front, -z, looks north)
        let b = t.city_solids(0., 0., 200., 200., 12.);
        assert_eq!(b.len(), 28);
        assert!((b[1] - 100.0).abs() < 1e-3 && (b[2] - 50.225).abs() < 1e-3, "{:?}", &b[..14]);
        assert!((b[3] - 0.63).abs() < 1e-3 && b[8] == STAND && b[9] == 0.0 && b[11] == 1.0 && b[12] == 100.0);
        assert!((b[15] - 103.225).abs() < 1e-3 && (b[16] - 50.0).abs() < 1e-3 && (b[17] - 0.5).abs() < 1e-3);
        assert!(t.knock(100.6, 50.2).is_empty());
        let l = t.knock(100.0, 50.225);
        assert_eq!((l.len(), l[0], l[2]), (9, 0.0, 0.0));
        assert_eq!(t.city_solids(0., 0., 200., 200., 12.).len(), 14);
        // laid again (an edit elsewhere): still down, and asked again it still says what it was
        t.set_edits(&[]);
        assert_eq!(t.city_solids(0., 0., 200., 200., 12.).len(), 14);
        assert_eq!(t.knock(100.0, 50.225), l);
        t.select(&ALL, 100., 2., -50., 45., 170., 400., 12.);
        assert_eq!(t.asked(), 1);
        assert!(t.city_solids(0., 0., 50., 50., 12.).is_empty());
    }

    /// a shop's goods stand at its wall, keep their ground when another chunk comes, give way to a stand of the city's,
    /// and go with their chunk
    #[test]
    fn fronts() {
        let mut t = kit();
        t.set_front_recipes(&[0]);
        let p = |x: f32| [FRONT, x, 20.0, 0.0, 0.0, 8.0];
        t.set_fronts(7, &[p(10.0), [31.0, 10.0, 20.0, 0.0, 0.0, 8.0]].concat());
        assert_eq!(t.grids[2].stands.len(), 1);
        assert!(t.fronts_moved() && !t.fronts_moved());
        t.grids[2].stands[0].z = 3.0;
        t.set_fronts(8, &p(60.0));
        assert_eq!(t.grids[2].stands.iter().filter(|s| s.z == 3.0).count(), 1);
        let mut r = [0.0; REC];
        (r[1], r[2], r[3]) = (60.0, 21.5, N);
        t.set_city(&r);
        assert_eq!(t.grids[2].stands.len(), 1);
        t.set_fronts(7, &[]);
        assert!(t.grids[2].stands.is_empty());
    }

    /// a loose one is drawn with its foot where its body says, turned and as large as it stood; where none stood, nothing
    #[test]
    fn a_loose_one_lies_where_its_body_is() {
        let mut t = kit();
        t.set_solids(&[0., 0., 0.5, 0., 1., 1., 1.]);
        t.set_city(&rec(0., 100., 50., N, 0., 1.));
        let h = std::f64::consts::FRAC_1_SQRT_2;
        // on its side: a quarter turn round three's x
        t.loose(100.0, 50.0, 7.0, 2.0, -3.0, h, 0.0, 0.0, h);
        let d = t.drawn;
        assert!((d[0] - 1.0).abs() < 1e-6 && (d[6] - 1.0).abs() < 1e-6 && (d[9] + 1.0).abs() < 1e-6, "{d:?}");
        assert!((d[12] - 7.0).abs() < 1e-5 && d[15] == 1.0);
        assert!(t.grids[0].stands[0].down);
        t.loose(10.0, 10.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0);
        assert_eq!((t.drawn[0], t.drawn[5], t.drawn[10], t.drawn[15]), (0.0, 0.0, 0.0, 1.0));
    }

    /// the grass's boxes: every middle, then every way and size, for the nearest the cap allows
    #[test]
    fn the_grass_is_told_in_two_runs() {
        let mut t = kit();
        t.set_solids(&[0., 0., 0.5, 0., 2., 1., 1.]);
        t.set_city(&[rec(0., 10., 5., 3.0, 0., 1.), rec(0., 20., 5., 4.0, 0., 1.)].concat());
        let b = t.press_boxes(15.0, 5.0, 50.0, 8);
        assert_eq!(b.len(), 16);
        assert_eq!((b[0], b[1], b[2], b[3], b[4], b[5]), (10.0, 3.0, -5.0, 0.0, 20.0, 4.0));
        assert!((b[10] * 2.0 - b[11]).abs() < 1e-6 && b[8..12] == b[12..16]);
        assert_eq!(t.press_boxes(15.0, 5.0, 50.0, 1).len(), 8);
    }
}
