//! The sea as it is drawn, for the physics: the page tells after each of its frames what sea it has just drawn (the state its own code keeps:
//! the swell's scrolled copies, the surf's clock and tide, the wind's waves, the wash as numbers) and which moment of the physics' time was
//! drawn with it; between two tellings it runs on by itself. The sums are the sea's own (wasm/accra-sea), as its frame has them for the eye
//! (lib.rs Sea::frame, "which side of the surface the camera is on") and buoy.rs for a hull, so that whoever swims is in the water one sees.
//!
//! Low and Medium draw one flat sheet with its waves only shaded on it: there the level is that sheet's. Which waves break where, and what
//! they do to a swimmer, is the same surf on every preset.
//!
//! Costs nothing where the page tells of no sea. A place: some 1 µs (examples/seacost.rs).
use accra_sea::bed::{Beach, OUT};
use accra_sea::read::{self, water_at};
use accra_sea::swell::{unhalf, Surf};
use accra_sea::waves::{Noise, Waves, COPIES, LAYER, MAX_LAYERS};
use accra_sea::windsea::Heights;

/// what one telling is made of, in 64-bit floats (src/game/seaFeed.ts writes it): then the sea block's 32-bit ones
pub const KIND: usize = 0;
pub const AT: usize = 1;
pub const TIDE: usize = 2;
pub const LIFT: usize = 3;
pub const SURF: usize = 4;
pub const WIND: usize = 12;
/// the sea's waves, and an inland water's own the same way: how many layers, the frame's middle (x, z), the copies, the layers
pub const OPEN: usize = 18;
pub const INLAND: usize = OPEN + WAVE_ROW;
pub const WAVE_ROW: usize = 3 + COPIES * 4 + MAX_LAYERS * LAYER;
pub const BLOCK_N: usize = INLAND + WAVE_ROW;
pub const HEAD: usize = BLOCK_N + 1;
/// the longest sea block there is (chain.rs BLOCK: 160 columns of 64 nodes)
pub const BLOCK: usize = 24 * 1024;

/// the kinds of sea a page draws: none; waves that stand up (High, Ultra); a flat sheet (Low, Medium)
pub const NONE: u8 = 0;
pub const WAVES: u8 = 1;
pub const SHEET: u8 = 2;

/// it runs on by itself no longer than this without a word from the page, s
const ALONE: f64 = 0.25;
/// the join between the sea's waves and the wash: over so many metres seaward of the wash's foot (ocean.wgsl ribbonVertex)
const JOIN: f32 = 4.0;
/// the sea's own water reaches this far inland of its shoreline at most, m: a cellar under sea level in the city is dry
const INLAND_MOST: f64 = 40.0;
const G: f64 = 9.81;

/// a window of a grid of half floats the page has whole: texels from the north-west, their middles half a texel in
#[derive(Default)]
pub struct Window {
    x0: f64,
    z0: f64,
    res: f64,
    w: usize,
    h: usize,
    v: Vec<f32>,
}
impl Window {
    /// `x0`, `z0`: the first texel's own corner (world x, z); `by`: what every number is taken times
    pub fn set(&mut self, x0: f64, z0: f64, res: f64, w: usize, by: f32, d: &[u16]) {
        let h = d.len() / w.max(1);
        (self.x0, self.z0, self.res, self.w, self.h) = (x0, z0, res, w, h);
        self.v.clear();
        self.v.extend(d[..w * h].iter().map(|v| unhalf(*v) * by));
    }
    pub fn floats(&mut self, x0: f64, z0: f64, res: f64, w: usize, d: &[f32]) {
        (self.x0, self.z0, self.res, self.w, self.h) = (x0, z0, res, w, d.len() / w.max(1));
        self.v.clear();
        self.v.extend_from_slice(&d[..self.w * self.h]);
    }
    pub fn clear(&mut self) {
        self.w = 0;
        self.h = 0;
    }
    /// between its texels, as the shaders take it; NaN past its edge
    pub fn at(&self, x: f64, z: f64) -> f64 {
        if self.w < 2 || self.h < 2 {
            return f64::NAN;
        }
        let (fx, fz) = ((x - self.x0) / self.res - 0.5, (z - self.z0) / self.res - 0.5);
        if !(fx >= 0.0 && fz >= 0.0 && fx < (self.w - 1) as f64 && fz < (self.h - 1) as f64) {
            return f64::NAN;
        }
        let (i, j) = (fx as usize, fz as usize);
        let (tx, tz, o) = (fx - i as f64, fz - j as f64, j * self.w + i);
        let v = |k: usize| self.v[k] as f64;
        (v(o) * (1.0 - tx) + v(o + 1) * tx) * (1.0 - tz) + (v(o + self.w) * (1.0 - tx) + v(o + self.w + 1) * tx) * tz
    }
}

/// waves that scroll: as they were told, what they go on by a second, and as they are now
struct Scroll {
    origin: [f64; 2],
    told: Waves,
    by: Waves,
    now: Waves,
}
impl Scroll {
    fn new() -> Self {
        Scroll { origin: [0.0; 2], told: Waves::new(), by: Waves::new(), now: Waves::new() }
    }
    /// `row`: WAVE_ROW numbers; `t`: 1 over the seconds of the sea's own clock since the last telling (0: nothing is known of how they go)
    fn tell(&mut self, row: &[f64], t: f64) {
        let n = (row[0] as usize).min(MAX_LAYERS);
        let (origin, copies, layers) = ([row[1], row[2]], &row[3..3 + COPIES * 4], &row[3 + COPIES * 4..]);
        // (a place in a picture that repeats: the short way round)
        let gone = |a: f64, b: f64| { let d = b - a; (d - d.round()) * t };
        if self.told.n != n || t <= 0.0 {
            self.by = Waves::new();
        } else {
            for k in (0..COPIES * 4).filter(|k| k % 4 < 2) {
                self.by.copies[k] = gone(self.told.copies[k], copies[k]);
            }
            // (told from another place than before: the layers' scrolls jumped with it, and go on as fast as they went)
            if self.origin == origin {
                for k in (0..n * LAYER).filter(|k| k % LAYER >= 4) {
                    self.by.layers[k] = gone(self.told.layers[k], layers[k]);
                }
            }
        }
        self.origin = origin;
        self.told.set(copies, layers, n);
        self.now = self.told.clone();
    }
    fn run(&mut self, dt: f64) {
        for (now, (told, by)) in self.now.copies.iter_mut().zip(self.told.copies.iter().zip(&self.by.copies)) {
            *now = told + by * dt;
        }
        let n = self.told.n * LAYER;
        for (now, (told, by)) in self.now.layers[..n].iter_mut().zip(self.told.layers[..n].iter().zip(&self.by.layers[..n])) {
            *now = told + by * dt;
        }
    }
    fn height(&self, noise: &Noise, x: f64, z: f64, cell: f64) -> f64 {
        if self.now.n == 0 { 0.0 } else { self.now.height_in(noise, x - self.origin[0], z - self.origin[1], cell) }
    }
}

/// what the sea is at a place, less the ground under it
#[derive(Clone, Copy, Debug, Default)]
pub struct Place {
    pub level: f64,
    /// how broken the water is, 0 to 1
    pub broken: f64,
    /// how high the surf's own waves stand there over the still sea, m
    pub surf: f64,
    /// how far off the shoreline, m (less than 0: up the beach); NaN: not known
    pub off: f64,
    /// in the wash: its speed up the beach, m/s, how deep it lies, m, the share of it that is the wash's and not the sea's, the way up
    pub wash: f64,
    pub film: f64,
    pub washed: f64,
    pub up: [f64; 2],
}

pub struct Sea {
    pub kind: u8,
    /// the physics' time the last telling was drawn at, the seconds the sea's clock goes on in one of the physics', and how far it has run on
    at: f64,
    rate: f64,
    run: f64,
    pub tide: f64,
    lift: f64,
    noise: Option<Noise>,
    /// how far the drawn waves carry the water sideways
    pub side: super::sideways::Sideways,
    waves: Scroll,
    lagoon: Scroll,
    surf: Box<Surf>,
    surf_told: [f64; 8],
    wind: Option<Box<Heights>>,
    wind_told: [f64; 6],
    /// the share of a second its clock goes on by (it goes faster in a stiffer wind)
    wind_by: f64,
    wind_next: f64,
    pub shore: Window,
    pub calm: Window,
    /// a telling as it comes in: written by the worker straight into it
    pub inbox: Vec<f64>,
    pub block: Vec<f32>,
    block_n: usize,
}

impl Default for Sea {
    fn default() -> Self {
        Self::new()
    }
}

impl Sea {
    pub fn new() -> Self {
        let mut surf = Box::new(Surf::new());
        surf.set_beach(Beach::default());
        Sea {
            kind: NONE,
            at: 0.0,
            rate: 1.0,
            run: 0.0,
            tide: 0.0,
            lift: 0.0,
            noise: None,
            side: Default::default(),
            waves: Scroll::new(),
            lagoon: Scroll::new(),
            surf,
            surf_told: [0.0; 8],
            wind: None,
            wind_told: [0.0; 6],
            wind_by: 0.0,
            wind_next: 0.0,
            shore: Window::default(),
            calm: Window::default(),
            inbox: vec![0.0; HEAD],
            block: vec![0.0; BLOCK],
            block_n: 0,
        }
    }
    /// the beaches as they are now (bed.rs Beach::read)
    pub fn beach(&mut self, row: &[f64]) {
        self.surf.set_beach(Beach::read(row));
        if self.kind != NONE {
            let s = self.surf_told;
            self.surf.follow(&s);
        }
    }
    pub fn noise(&mut self, k: usize, size: usize, heights: &[f32]) {
        let n = size * size;
        let v = self.noise.get_or_insert_with(|| Noise::new(size));
        if v.size != size {
            *v = Noise::new(size);
        }
        v.heights[k * n..(k + 1) * n].copy_from_slice(&heights[..n]);
        self.side.field(k, size);
    }
    /// what the page wrote in `inbox` (and `block`) taken in
    pub fn told(&mut self) {
        let i = std::mem::take(&mut self.inbox);
        let was = self.kind;
        self.kind = i[KIND] as u8;
        self.tide = i[TIDE];
        self.lift = i[LIFT];
        self.block_n = (i[BLOCK_N] as usize).min(BLOCK);
        if self.kind == NONE {
            self.inbox = i;
            return;
        }
        if let Some(n) = &self.noise { self.side.work(n); self.side.room(); }
        let gone = i[AT] - self.at;
        // how fast its clock goes against the physics': the page's frames come as they come, so it is taken over some of them, but for a jump
        // (slow motion, a pause); the first word of a sea, or one after a long silence: as fast
        let clock = i[SURF + 1] - self.surf_told[1];
        let known = was != NONE && gone > 1e-4 && gone < 1.0 && (0.0..1.0).contains(&clock);
        if !known {
            self.rate = 1.0;
        } else {
            let now = (clock / gone).min(8.0);
            self.rate += (now - self.rate) * if (now - self.rate).abs() > 0.5 { 1.0 } else { 0.15 };
        }
        // (the waves by the sea's own clock: how they go on a second of it is known to the last figure)
        let by = if known && clock > 1e-4 { 1.0 / clock } else { 0.0 };
        if by > 0.0 {
            // (the wind's clock starts anew every PERIOD)
            let w = i[WIND + 5] - self.wind_told[5];
            if w >= 0.0 { self.wind_by = (w * by).min(16.0); }
        } else if !known {
            self.wind_by = 0.0;
        }
        self.at = i[AT];
        self.run = 0.0;
        self.side.fresh();
        self.surf_told.copy_from_slice(&i[SURF..SURF + 8]);
        self.surf.keep_up(&self.surf_told);
        self.waves.tell(&i[OPEN..INLAND], by);
        self.lagoon.tell(&i[INLAND..BLOCK_N], by);
        self.wind_told.copy_from_slice(&i[WIND..WIND + 6]);
        if self.wind_told[3] > 0.0 && self.kind == WAVES {
            let now = self.wind_told;
            self.wind.get_or_insert_with(|| Box::new(Heights::new())).set(now);
            self.wind_next = 1.0 / 60.0;
        } else if let Some(w) = &mut self.wind {
            w.set([0.0; 6]);
        }
        self.inbox = i;
    }
    /// the sea as it is at the physics' `time`
    pub fn go(&mut self, time: f64) {
        if self.kind == NONE {
            return;
        }
        let dt = (time - self.at).clamp(-0.1, ALONE);
        if dt == self.run {
            return;
        }
        self.run = dt;
        self.side.fresh();
        let own = dt * self.rate;
        self.surf.at_time(self.surf_told[1] + own);
        self.waves.run(own);
        self.lagoon.run(own);
        // (its sheet is summed whole: 60 times a second at most)
        if self.kind == WAVES && self.wind_by > 0.0 && dt >= self.wind_next {
            if let Some(w) = &mut self.wind {
                let mut now = self.wind_told;
                now[5] += own * self.wind_by;
                w.set(now);
                self.wind_next = dt + 1.0 / 60.0;
            }
        }
    }

    /// what of the sea is wanted with the player at (x, z): 0 nothing, 1 it, 2 the wash along the shore with it
    pub fn wants(&self, x: f64, z: f64) -> u8 {
        let off = -self.shore.at(x, z);
        if off.is_nan() || off < -260.0 { 0 } else if off < -60.0 || off > 120.0 { 1 } else { 2 }
    }
    /// whether the sea can be at a place at all, by how far off the shore that is
    pub fn reaches(&self, x: f64, z: f64) -> bool {
        self.kind != NONE && -self.shore.at(x, z) > -INLAND_MOST
    }
    /// the waves past the wash: the height over the mean sea, how broken, the surf's own height
    fn open(&self, x: f64, z: f64, off: f64) -> [f64; 3] {
        // (as it is drawn: the water there has come from beside it)
        let (x, z, off) = match &self.noise {
            Some(n) if self.kind == WAVES && self.waves.now.n > 0 && self.side.on() && off < 700.0 => {
                let [x, z] = self.side.back(&self.waves.now, self.waves.origin, n, x, z, &|x, z| self.leans(x, z));
                (x, z, -self.shore.at(x, z))
            }
            _ => (x, z, off),
        };
        self.stands(x, z, off)
    }
    /// for the checks: where the page draws the water that stands at (x, z), and how high
    pub fn drawn(&self, x: f64, z: f64) -> Option<[f64; 3]> {
        let n = self.noise.as_ref().filter(|_| self.side.on())?;
        let d = self.side.on_from(&self.waves.now, self.waves.origin, n, x, z, self.leans(x, z));
        Some([x + d[0], z + d[1], self.stands(x, z, -self.shore.at(x, z))[0]])
    }
    /// the same before it is carried sideways
    fn stands(&self, x: f64, z: f64, off: f64) -> [f64; 3] {
        let calm = { let c = self.calm.at(x, z); if c.is_nan() { 0.0 } else { c.clamp(0.0, 1.0) } };
        let known = off.is_finite();
        let (up, broken, cell) = if known { self.surf.height_in(x, -z, off, calm) } else { (0.0, 0.0, 0.0) };
        if self.kind == SHEET {
            return [self.tide + self.lift, broken, up];
        }
        let still = 1.0 - self.surf.stilled(x, -z) as f64;
        let mut y = self.tide + up;
        if let Some(n) = &self.noise {
            y += self.waves.height(n, x, z, cell) * (1.0 - calm) * still * if known { self.surf.chop(off) } else { 1.0 };
        }
        if let Some(w) = &self.wind {
            y += w.height_in(x, z, cell) * (1.0 - 0.85 * calm) * still;
        }
        [y, broken, up]
    }
    /// how much of the sea's own waves there is at a place, how deep its bed lies under the mean sea (ocean.wgsl vs_grid, sampleWaves), and how wide the
    /// cells of the mesh are
    fn leans(&self, x: f64, z: f64) -> (f64, f64, f64) {
        let off = -self.shore.at(x, z);
        if !off.is_finite() { return (0.0, 0.0, 0.0); }
        let calm = { let c = self.calm.at(x, z); if c.is_nan() { 0.0 } else { c.clamp(0.0, 1.0) } };
        let share = (1.0 - calm) * (1.0 - self.surf.stilled(x, -z) as f64) * self.surf.chop(off);
        (share, self.surf.beach.bed.depth(off, self.surf.beach.shore.bar(x, -z).0), self.surf.height_in(x, -z, off, calm).2)
    }
    /// how high an inland water's own small waves stand at a place
    pub fn ripple(&self, x: f64, z: f64) -> f64 {
        match &self.noise { Some(n) if self.kind == WAVES => self.lagoon.height(n, x, z, 0.0), _ => 0.0 }
    }
    /// the sea at (x, z), world m
    pub fn place(&self, x: f64, z: f64) -> Place {
        let off = -self.shore.at(x, z);
        let mut o = Place { off, ..Place::default() };
        // (the wash along the shore near whoever the page looks at)
        let wash = if self.block_n > 0 && !(off > 30.0) { water_at(&self.block[..self.block_n], x as f32, z as f32) } else { None };
        // (the plain sheet: one flat plane, drawn as far as the still water goes and up the sand to the wash's front: plainSurf.ts dSea)
        if self.kind == SHEET {
            [o.level, o.broken, o.surf] = self.open(x, z, off);
            let wet = match wash { Some(w) => w.s < 0.0 || (w.s < w.tip && w.depth > 0.0), None => !(off < 0.0) };
            if let Some(w) = wash.filter(|w| w.s > read::FOOT) {
                o.up = [w.up[0] as f64, w.up[1] as f64];
                o.wash = w.speed as f64;
            }
            (o.washed, o.film) = if wet { (0.0, 0.0) } else { (1.0, 0.0) };
            return o;
        }
        let near = wash.filter(|w| w.s > read::FOOT - JOIN);
        if let Some(w) = near {
            o.washed = (((w.s - read::FOOT) / JOIN + 1.0).clamp(0.0, 1.0)) as f64;
            o.washed *= o.washed * (3.0 - 2.0 * o.washed);
            o.up = [w.up[0] as f64, w.up[1] as f64];
            o.wash = w.speed as f64;
            o.film = w.depth as f64;
        }
        if o.washed < 1.0 {
            [o.level, o.broken, o.surf] = self.open(x, z, off);
        }
        if let Some(w) = near {
            // (a wave comes in over the wash's own sheet too, as far as the still water goes, and never lays the sand bare: ribbonVertex)
            if o.washed >= 1.0 && self.kind == WAVES && off.is_finite() && off + self.surf.up() > -0.6 {
                (o.surf, o.broken) = self.surf.height(x, -z, off, 0.0);
            }
            let (bed, deep) = if w.s <= read::FOOT { ((w.foot - w.start) as f64, w.start as f64) } else { ((w.level - w.depth) as f64, w.depth as f64) };
            let film = bed + if deep > 0.0 { (deep + if self.kind == WAVES { o.surf } else { 0.0 }).max(0.35 * deep) } else { 0.0 };
            if w.s > read::FOOT { o.film = film - bed; }
            o.level += (film - o.level) * o.washed;
        }
        o
    }

    /// which way the water itself goes at a place `depth` deep (m/s, east and south): the waves' own to and fro, the push of a broken one,
    /// the wash up the sand and its backwash, the water that goes back out between: everywhere a little along the bed, and in the gaps of the
    /// bar, the rips, as fast as a man swims
    pub fn flow(&self, p: &Place, x: f64, z: f64, depth: f64) -> [f64; 2] {
        let (mut fx, mut fz) = (0.0, 0.0);
        if p.washed > 0.0 {
            fx += p.up[0] * p.wash * p.washed;
            fz += p.up[1] * p.wash * p.washed;
        }
        if p.washed >= 1.0 || !p.off.is_finite() || p.off > OUT {
            return [fx, fz];
        }
        // (toward the shore: the way the distance to it falls)
        let e = 4.0;
        let d = |x: f64, z: f64| { let v = self.shore.at(x, z); if v.is_nan() { -p.off } else { v } };
        let (gx, gz) = (d(x + e, z) - d(x - e, z), d(x, z + e) - d(x, z - e));
        let l = (gx * gx + gz * gz).sqrt();
        if l < 1e-6 {
            return [fx, fz];
        }
        let (ix, iz) = (gx / l, gz / l);
        let deep = depth.max(0.4);
        let c = (G * deep.min(8.0)).sqrt();
        // (the water under a crest goes with it, under a trough against it; what has broken runs with the wave)
        let sway = (p.surf / deep * c).clamp(-1.6, 2.4);
        let bore = p.broken * 0.55 * c;
        // (what the waves bring in goes out again: about a hand's breadth a second, more where more breaks)
        let surf = accra_sea::bed::smooth(130.0, 40.0, p.off) * self.surf.on * self.surf.ease;
        let (_, rip) = self.surf.beach.shore.bar(x, -z);
        // (a rip is a neck: slow at the shore, fastest over the bar, spent past it)
        let neck = accra_sea::bed::smooth(3.0, 25.0, p.off) * accra_sea::bed::smooth(150.0, 80.0, p.off);
        let back = 0.12 * surf + 1.3 * rip * neck * self.surf.on * self.surf.ease;
        let v = (sway + bore - back) * (1.0 - p.washed);
        [fx + ix * v, fz + iz * v]
    }
}
