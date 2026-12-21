//! The palms: one unbranched stem as a tube (mesh.rs tubes) and a crown of fronds on the golden angle, generated here
//! since 11 Dec 2026 and dressed since 12 Dec 2026 in downloaded models' own pictures (tools/veg/kits/palmkit.py: the
//! coconut in evolveduk's "Coconut Palm", its nuts in RWA's green coconut, the royal palm in PlantCatalog's "Realistic
//! HD Royal palm (19/25)", all CC BY 4.0). Kobina: "use the textures, bole and fronds from the models and apply them to
//! the old coconut and royal palm models which could be programmatically generated ... study the shapes very well
//! especially the origin of the fronds which is not an empty hole like you made it and the base/root area".
//!
//! The shapes, as measured on those models (docs/worklog/palms-session.md):
//!  - a frond springs from a closed crown, never round a hole. The royal palm's stalks all leave the upper part of its
//!    crownshaft, within 20 cm of its axis (the 19 m model: 16 stalks from 14.0 to 14.8 m on a crownshaft from 12.4 to
//!    15.1 m), the crownshaft narrowing there from 0.14 to 0.09 m into the spear, the unopened leaf standing 3 m above.
//!    A coconut's fronds leave a knob of clasping leaf bases wrapped in fibre (the model's boots) on the stem's top, the
//!    youngest at its apex, the oldest round its foot; its nuts hang in bunches on stalks from between them.
//!  - a frond is a bare stalk (the royal's 0.9 of its 3.9 m) and then its leaflets; the royal's leave the rachis at 44
//!    to 82 degrees in an upper and a lower rank a side, the coconut's in one, hanging in a V.
//!  - the foot: the royal's stem swells to 1.4 times its girth over its last metre, on a mat of roots reaching 0.5 to
//!    0.8 m out into the ground; a coconut's on a swollen bole, a skirt of thin roots round it.
//! Every frond is a limb of its own, so the wind (src/render/vegetation.ts vegLimb) swings each one from the crown, its
//! stalk with it; each of its vertices keeps its point on the rachis as its card centre, so a frond narrows onto its
//! rachis, whole, where the crown thins with distance. The crown's foot (knob, crownshaft, spear) and the nuts keep a
//! rank of -1: never thinned, never swung.
use crate::grow::{Lobe, Node, Tree};
use crate::math::{smoothstep, v3, Rng, V3, UP};
use crate::mesh::{Mesh, Shade, KIND_PALM};
use crate::species::{Species, Twig};
use std::f32::consts::{PI, TAU};

/** a region of the twig atlas (uv, from its foot up) */
#[derive(Clone, Copy, Debug)]
pub struct Rect { pub u0: f32, pub v0: f32, pub u1: f32, pub v1: f32 }
impl Rect {
    /** the uv at (s across x, t up y), 0..1 over the region */
    fn at(&self, s: f32, t: f32) -> [f32; 2] { [self.u0 + (self.u1 - self.u0) * s, self.v0 + (self.v1 - self.v0) * t] }
}

/** a palm's kit (palmkit.py kit.txt): its regions of the atlas, its bark's tile, its leaves' mean, its numbers */
pub struct Kit { regions: Vec<(String, Rect)>, extra: Vec<(String, Vec<f32>)>, pub tile: f32, pub leaf: [f32; 3] }
impl Kit {
    /** kit.txt, its picture laid in an atlas `aw` x `ah` at pixel (bx, by) from the atlas's foot */
    pub fn parse(text: &str, bx: usize, by: usize, aw: usize, ah: usize) -> Kit {
        let mut k = Kit { regions: Vec::new(), extra: Vec::new(), tile: 1.0, leaf: [0.05, 0.08, 0.03] };
        for line in text.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')) {
            let w: Vec<&str> = line.split_whitespace().collect();
            let nums: Vec<f32> = w[1..].iter().filter_map(|x| x.parse().ok()).collect();
            match w[0] {
                "region" => {
                    let r: Vec<f32> = w[2..6].iter().map(|x| x.parse().unwrap()).collect();
                    k.regions.push((w[1].into(), Rect {
                        u0: (bx as f32 + r[0]) / aw as f32, v0: (by as f32 + r[1]) / ah as f32,
                        u1: (bx as f32 + r[2]) / aw as f32, v1: (by as f32 + r[3]) / ah as f32,
                    }));
                }
                "tile" => k.tile = nums[0],
                "leaf" => k.leaf = [nums[0], nums[1], nums[2]],
                key => k.extra.push((key.into(), nums)),
            }
        }
        k
    }
    pub fn region(&self, name: &str) -> Rect {
        self.regions.iter().find(|r| r.0 == name).unwrap_or_else(|| panic!("kit: no region {name}")).1
    }
    fn num(&self, name: &str, i: usize) -> f32 {
        self.extra.iter().find(|r| r.0 == name).unwrap_or_else(|| panic!("kit: no {name}")).1[i]
    }
}

pub struct Frond {
    base: V3,
    /** its heading (level) and the level side across it */
    head: V3,
    side: V3,
    len: f32,
    /** its angle from level at the foot, and how much it turns down over its length (rad) */
    elev: f32,
    bend: f32,
    /** its leaflets' reach out from the rachis, at their longest */
    width: f32,
    /** its bare stalk's length, and the stalk's radius at its foot */
    stalk: f32,
    r0: f32,
    /** dead, and (the royal's) yellowing, its leaflets drying from their tips */
    dead: bool,
    semi: bool,
    /** where along it the rachis turns down: its angle falls by `bend` x s^curl (1.3: late, an arch; a royal's dying
     *  frond 0.3 to 0.35: at once, a hook hanging straight down against the stem, as on the 11 m model, its tip about
     *  as far below its foot as it stands out) */
    curl: f32,
    var: f32,
    limb: u8,
    /** where along its picture it starts (the coconut's picture runs several times along a frond) */
    phase: f32,
}

pub struct Palm {
    pub stem: Tree,
    /** what it was grown with */
    pub o: PalmOpts,
    /** the roots round its foot, each its points from inside the bole out to its blunt end, with their radii (drawn by
     *  `root_tubes`, not as the stem's side chains: see there) */
    roots: Vec<Vec<(V3, f32)>>,
    royal: bool,
    fronds: Vec<Frond>,
    /** the stem's top */
    top: V3,
    /** the crown's foot as a body of revolution about the stem's top: (height over it, radius), from below the top up
     *  to its apex (the coconut's knob, the royal palm's crownshaft) */
    foot: Vec<(f32, f32)>,
    /** the royal palm's spear: its foot's height over the top, its length, its radius at the foot */
    spear: Option<(f32, f32, f32)>,
    /** the coconuts: centre, radius, the way the nut hangs, green or yellow */
    nuts: Vec<(V3, f32, V3, bool)>,
    /** their bunches' stalks: from, to */
    bunches: Vec<(V3, V3)>,
}

const GOLDEN: f32 = 2.399_963;
/** the royal palm's mound of roots round its foot, on top of its fringe of short ones lying on the soil (see `grow`) */
const ROYAL_MOUND: usize = 84;

/** A palm's options: what the plant playground's palm section sets (Kobina, 12 Dec 2026: "add them", the settings a palm
 *  had none of, every number of its shape having been a constant here), as a flat array (`O_*`, tools/veg/palmopts.ts
 *  names them) in the playground (web.rs `grow_palm`) and on the bake's models.txt line after `palm` (treebake.rs).
 *  `PalmOpts::of` is the palm as it was grown before it had options: a preset saved at its defaults bakes the same bytes.
 *  The wind's and the bark tint's numbers are the game shader's (src/veg/palms.gen.ts), not here. */
#[derive(Clone, Copy, Debug)]
pub struct PalmOpts {
    /** the species with the options that are its own fields: seed, stem height (trunk_h), girth (trunk_r), fronds
     *  (limbs), frond length (limb_len), arch (droop), leaflets' reach (card, the coconut's), foot swell (flare,
     *  flare_h, foot_lobes, foot_amp) */
    pub sp: Species,
    pub royal: bool,
    /** the stem: how much narrower at its top (a share of its girth), the royal's swelling in its middle, how far its top
     *  stands out to one side of its foot (m), the share of it at its top that curves back up to upright (the neck), how
     *  far it wanders side to side along its length (m) */
    pub taper: f32, pub swell: f32, pub bow: f32, pub neck: f32, pub gnarl: f32,
    /** the roots: the fringe lying on the soil (how many, the longest's reach in m, their girth x), the mound (how many,
     *  its reach x) */
    pub roots: usize, pub root_reach: f32, pub root_thick: f32, pub mound: usize, pub mound_reach: f32,
    /** the crown: dead fronds, the royal's yellowing ones (its next oldest), the youngest and oldest fronds' angle from
     *  level (deg), the leaflets'
     *  reach x (the royal's; the coconut's is `sp.card`), the bare stalk's share of a frond and its girth at the foot
     *  (m), how far the leaflets hang x, how far each frond strays from the golden angle (rad) */
    pub dead: usize, pub semi: usize, pub rise: f32, pub fall: f32, pub leaflet: f32, pub stalk: f32, pub stalk_r: f32, pub hang: f32, pub scatter: f32,
    /** the crown's foot: the coconut's knob, its height x and width x; the royal's crownshaft, its length (a share of the
     *  stem) and width x, its spear's length (a share of the stem) and girth (a share of the stem's top) */
    pub foot_len: f32, pub foot_w: f32, pub spear_len: f32, pub spear_w: f32,
    /** the coconuts: bunches, nuts in a bunch (fewest, most), their size x, how many of the bunches are green */
    pub bunches: usize, pub nuts_lo: usize, pub nuts_hi: usize, pub nut_size: f32, pub green: usize,
    /** the bark's length up the stem a picture covers (m; 0: the kit's own), so how far apart its rings are */
    pub tile: f32,
    /** detail: rows along a frond near, middle and far; every how many fronds far off; a stalk's sides near; the
     *  crown foot's sides near; a nut's sides near; the stem's sides middle and far */
    pub rows: [usize; 3], pub far_every: usize, pub stalk_sides: usize, pub foot_sides: usize, pub nut_sides: usize, pub stem_sides: [usize; 2],
}

/** the flat array's slots (tools/veg/palmopts.ts) */
pub const O_KIND: usize = 0; pub const O_SEED: usize = 1; pub const O_HEIGHT: usize = 2; pub const O_GIRTH: usize = 3;
pub const O_TAPER: usize = 4; pub const O_SWELL: usize = 5; pub const O_BOW: usize = 6; pub const O_FLARE: usize = 7;
pub const O_FLARE_H: usize = 8; pub const O_LOBES: usize = 9; pub const O_LOBE_AMP: usize = 10; pub const O_ROOTS: usize = 11;
pub const O_ROOT_REACH: usize = 12; pub const O_ROOT_THICK: usize = 13; pub const O_MOUND: usize = 14; pub const O_MOUND_REACH: usize = 15;
pub const O_FRONDS: usize = 16; pub const O_DEAD: usize = 17; pub const O_FROND_LEN: usize = 18; pub const O_DROOP: usize = 19;
pub const O_RISE: usize = 20; pub const O_FALL: usize = 21; pub const O_LEAFLET: usize = 22; pub const O_STALK: usize = 23;
pub const O_STALK_R: usize = 24; pub const O_HANG: usize = 25; pub const O_SCATTER: usize = 26; pub const O_FOOT_LEN: usize = 27;
pub const O_FOOT_W: usize = 28; pub const O_SPEAR_LEN: usize = 29; pub const O_SPEAR_W: usize = 30; pub const O_BUNCHES: usize = 31;
pub const O_NUTS_LO: usize = 32; pub const O_NUTS_HI: usize = 33; pub const O_NUT_SIZE: usize = 34; pub const O_GREEN: usize = 35;
pub const O_TILE: usize = 36; pub const O_ROWS: usize = 37; pub const O_FAR_EVERY: usize = 40; pub const O_STALK_SIDES: usize = 41;
pub const O_FOOT_SIDES: usize = 42; pub const O_NUT_SIDES: usize = 43; pub const O_STEM_SIDES: usize = 44;
pub const O_NECK: usize = 46; pub const O_GNARL: usize = 47; pub const O_SEMI: usize = 48;
pub const O_N: usize = 49;

impl PalmOpts {
    /** the palm as grown before it had options (12 Dec 2026), from its species */
    pub fn of(sp: &Species) -> PalmOpts {
        let royal = sp.twig == Twig::RoyalPalm;
        PalmOpts {
            sp: *sp, royal,
            taper: if royal { 0.40 } else { 0.26 }, swell: if royal { 0.22 } else { 0.0 }, bow: if royal { 0.0 } else { 0.22 },
            neck: if royal { 0.3 } else { 0.45 }, gnarl: 0.0,
            roots: if royal { 0 } else { 32 }, root_reach: if royal { 0.22 } else { 0.18 }, root_thick: 1.0,
            mound: if royal { ROYAL_MOUND } else { 0 }, mound_reach: 1.0,
            dead: if royal { 1 } else { 2 }, semi: if royal { 2 } else { 0 }, rise: if royal { 72.0 } else { 82.0 }, fall: if royal { -28.0 } else { -58.0 }, leaflet: 1.0,
            stalk: if royal { 0.2 } else { 0.15 }, stalk_r: if royal { 0.075 } else { 0.08 }, hang: 1.0, scatter: if royal { 0.25 } else { 0.12 },
            foot_len: if royal { 0.19 } else { 1.0 }, foot_w: 1.0, spear_len: 0.2, spear_w: 0.32,
            bunches: if royal { 0 } else { 4 }, nuts_lo: 5, nuts_hi: 8, nut_size: 1.0, green: 3,
            tile: 0.0,
            rows: [12, 4, 3], far_every: 2, stalk_sides: 5, foot_sides: 12, nut_sides: 8, stem_sides: [12, 5],
        }
    }
    /** from the flat array (`O_*`), on its species (the kind's): a slot it has not, the species' default */
    pub fn new(a: &[f32], sp: &Species) -> PalmOpts {
        let mut o = PalmOpts::of(sp);
        let f = |i: usize, d: f32| a.get(i).copied().filter(|v| v.is_finite()).unwrap_or(d);
        let n = |i: usize, d: usize| f(i, d as f32).round().max(0.0) as usize;
        o.sp.seed = f(O_SEED, sp.seed as f32).round().max(0.0) as u64;
        o.sp.trunk_h = f(O_HEIGHT, sp.trunk_h).max(0.5); o.sp.trunk_r = f(O_GIRTH, sp.trunk_r).max(0.02);
        o.taper = f(O_TAPER, o.taper); o.swell = f(O_SWELL, o.swell); o.bow = f(O_BOW, o.bow);
        o.neck = f(O_NECK, o.neck).clamp(0.05, 1.0 - LEAN_BASE); o.gnarl = f(O_GNARL, o.gnarl).max(0.0);
        o.sp.flare = f(O_FLARE, sp.flare); o.sp.flare_h = f(O_FLARE_H, sp.flare_h).max(0.05);
        o.sp.foot_lobes = n(O_LOBES, sp.foot_lobes as usize) as u32; o.sp.foot_amp = f(O_LOBE_AMP, sp.foot_amp);
        o.roots = n(O_ROOTS, o.roots); o.root_reach = f(O_ROOT_REACH, o.root_reach).max(0.01); o.root_thick = f(O_ROOT_THICK, o.root_thick).max(0.05);
        o.mound = n(O_MOUND, o.mound); o.mound_reach = f(O_MOUND_REACH, o.mound_reach).max(0.05);
        o.sp.limbs = n(O_FRONDS, sp.limbs).clamp(3, 31); o.dead = n(O_DEAD, o.dead).min(o.sp.limbs - 2);
        // (the yellowing fronds are the royal's alone: the coconut's kit has no picture of them)
        o.semi = if o.royal { n(O_SEMI, o.semi).min(o.sp.limbs - 2 - o.dead) } else { 0 };
        o.sp.limb_len = f(O_FROND_LEN, sp.limb_len).max(0.3); o.sp.droop = f(O_DROOP, sp.droop);
        o.rise = f(O_RISE, o.rise); o.fall = f(O_FALL, o.fall);
        o.leaflet = f(O_LEAFLET, o.leaflet).max(0.05);
        // (the coconut's leaflets' reach is its species' card; the royal's its picture's, times this)
        if !o.royal { o.sp.card = sp.card * o.leaflet; }
        o.stalk = f(O_STALK, o.stalk).clamp(0.02, 0.8); o.stalk_r = f(O_STALK_R, o.stalk_r).max(0.005);
        o.hang = f(O_HANG, o.hang); o.scatter = f(O_SCATTER, o.scatter).max(0.0);
        o.foot_len = f(O_FOOT_LEN, o.foot_len).max(0.02); o.foot_w = f(O_FOOT_W, o.foot_w).max(0.2);
        o.spear_len = f(O_SPEAR_LEN, o.spear_len).max(0.0); o.spear_w = f(O_SPEAR_W, o.spear_w).max(0.02);
        o.bunches = n(O_BUNCHES, o.bunches).min(6); o.nuts_lo = n(O_NUTS_LO, o.nuts_lo).max(1); o.nuts_hi = n(O_NUTS_HI, o.nuts_hi).max(o.nuts_lo);
        o.nut_size = f(O_NUT_SIZE, o.nut_size).max(0.2); o.green = n(O_GREEN, o.green);
        if o.royal { o.bunches = 0; }
        o.tile = f(O_TILE, o.tile).max(0.0);
        for k in 0..3 { o.rows[k] = n(O_ROWS + k, o.rows[k]).max(1); }
        o.far_every = n(O_FAR_EVERY, o.far_every).max(1);
        o.stalk_sides = n(O_STALK_SIDES, o.stalk_sides).max(3); o.foot_sides = n(O_FOOT_SIDES, o.foot_sides).max(4);
        o.nut_sides = n(O_NUT_SIDES, o.nut_sides).max(3);
        for k in 0..2 { o.stem_sides[k] = n(O_STEM_SIDES + k, o.stem_sides[k]).max(3); }
        o
    }
    /** the flat array (`O_*`) */
    pub fn flat(&self) -> Vec<f32> {
        let mut a = vec![0.0f32; O_N];
        let sp = &self.sp;
        a[O_KIND] = if self.royal { 1.0 } else { 0.0 }; a[O_SEED] = sp.seed as f32; a[O_HEIGHT] = sp.trunk_h; a[O_GIRTH] = sp.trunk_r;
        a[O_TAPER] = self.taper; a[O_SWELL] = self.swell; a[O_BOW] = self.bow; a[O_FLARE] = sp.flare; a[O_FLARE_H] = sp.flare_h;
        a[O_LOBES] = sp.foot_lobes as f32; a[O_LOBE_AMP] = sp.foot_amp; a[O_ROOTS] = self.roots as f32; a[O_ROOT_REACH] = self.root_reach;
        a[O_ROOT_THICK] = self.root_thick; a[O_MOUND] = self.mound as f32; a[O_MOUND_REACH] = self.mound_reach;
        a[O_FRONDS] = sp.limbs as f32; a[O_DEAD] = self.dead as f32; a[O_FROND_LEN] = sp.limb_len; a[O_DROOP] = sp.droop;
        a[O_RISE] = self.rise; a[O_FALL] = self.fall; a[O_LEAFLET] = self.leaflet; a[O_STALK] = self.stalk; a[O_STALK_R] = self.stalk_r;
        a[O_HANG] = self.hang; a[O_SCATTER] = self.scatter; a[O_FOOT_LEN] = self.foot_len; a[O_FOOT_W] = self.foot_w;
        a[O_SPEAR_LEN] = self.spear_len; a[O_SPEAR_W] = self.spear_w; a[O_BUNCHES] = self.bunches as f32; a[O_NUTS_LO] = self.nuts_lo as f32;
        a[O_NUTS_HI] = self.nuts_hi as f32; a[O_NUT_SIZE] = self.nut_size; a[O_GREEN] = self.green as f32; a[O_TILE] = self.tile;
        for k in 0..3 { a[O_ROWS + k] = self.rows[k] as f32; }
        a[O_FAR_EVERY] = self.far_every as f32; a[O_STALK_SIDES] = self.stalk_sides as f32; a[O_FOOT_SIDES] = self.foot_sides as f32;
        a[O_NUT_SIDES] = self.nut_sides as f32;
        for k in 0..2 { a[O_STEM_SIDES + k] = self.stem_sides[k] as f32; }
        a[O_NECK] = self.neck; a[O_GNARL] = self.gnarl; a[O_SEMI] = self.semi as f32;
        a
    }
}

impl Palm {
    /** the crown's foot's radius at a height over the stem's top */
    fn foot_r(&self, h: f32) -> f32 {
        let f = &self.foot;
        if h <= f[0].0 { return f[0].1; }
        for w in f.windows(2) {
            if h <= w[1].0 { let t = (h - w[0].0) / (w[1].0 - w[0].0); return w[0].1 + (w[1].1 - w[0].1) * t; }
        }
        f[f.len() - 1].1
    }
}

/** the share of a leaning stem at its foot that turns from upright into its lean: its flare stays on the ground */
pub const LEAN_BASE: f32 = 0.12;

/** a stem of length `h` leaning by `a` (rad): upright at the ground and turning into the lean over its first
 *  `LEAN_BASE`, straight to its last `neck` share and then curving back up to upright at its top: (out, up) at `s`
 *  along it. The game's bend of a palm is the same curve (src/render/vegetation.ts vegBend) */
pub fn leaning(a: f32, s: f32, h: f32, neck: f32) -> (f32, f32) {
    let neck = neck.clamp(0.0, 1.0 - LEAN_BASE);
    let (s1, s0, l) = (h * LEAN_BASE, h * (1.0 - neck), h * neck);
    if a.abs() < 1e-5 { return (0.0, s); }
    let r1 = s1 / a;
    if s <= s1 { let t = a * s / s1; return (r1 * (1.0 - t.cos()), r1 * t.sin()); }
    let (x1, y1) = (r1 * (1.0 - a.cos()) + (s.min(s0) - s1) * a.sin(), r1 * a.sin() + (s.min(s0) - s1) * a.cos());
    if s <= s0 || l < 1e-5 { return (x1, y1); }
    let ang = a * (1.0 - ((s - s0) / l).min(1.0));
    (x1 + l / a * (ang.cos() - a.cos()), y1 + l / a * (a.sin() - ang.sin()))
}

/** the lean at the foot that takes the top of a stem of length `h` `bow` m out (bisected; at most 80 degrees) */
fn lean_for(bow: f32, h: f32, neck: f32) -> f32 {
    if bow <= 0.0 { return 0.0; }
    let (mut lo, mut hi) = (0.0f32, 1.4f32);
    if leaning(hi, h, h, neck).0 <= bow { return hi; }
    for _ in 0..40 {
        let m = 0.5 * (lo + hi);
        if leaning(m, h, h, neck).0 < bow { lo = m; } else { hi = m; }
    }
    0.5 * (lo + hi)
}

/** the palm as it was grown before it had options (the bake, where its models.txt line gives none) */
pub fn grow(sp: &Species, kit: &Kit) -> Palm { grow_with(&PalmOpts::of(sp), kit) }

pub fn grow_with(o: &PalmOpts, kit: &Kit) -> Palm {
    let sp = &o.sp;
    let royal = o.royal;
    let mut rng = Rng::new(sp.seed * 31 + 7);
    // ---- the stem: leaning from its foot by the angle that takes its top `bow` m out to one side, straight for most of
    // its length, and over its top `neck` share curving back up to upright; where `gnarl` is set, wandering side to side
    // as well, the wander dying away before the neck. However a palm leans or wanders its neck stands up under the crown
    // (Kobina, 12 Dec 2026: "no matter how a palm tree bows or become gnarly, their neck area always stays up"; the
    // game's own lean of a placement, src/render/vegetation.ts vegBend, keeps it up the same way). Before, the bow was an
    // arc out and back, its top turned in towards the foot under the upright crown
    // (twice the rings where it wanders, its curves smooth; a straight or leaning stem as it was)
    let n = if o.gnarl > 0.01 { 24 } else { 12 };
    let bow_dir = v3(1.0, 0.0, 0.3).norm();
    let across = v3(-bow_dir.z, 0.0, bow_dir.x);
    let lean = lean_for(o.bow, sp.trunk_h, o.neck);
    let mut rs = Rng::new(sp.seed * 131 + 17);
    let (g1, g2, f1, f2) = (rs.range(0.0, TAU), rs.range(0.0, TAU), rs.range(0.6, 1.3), rs.range(0.5, 1.2));
    let calm = (1.0 - 0.6 * o.neck).max(0.2);
    let mut nodes: Vec<Node> = Vec::with_capacity(n + 64);
    for i in 0..=n {
        let t = i as f32 / n as f32;
        let (out, up) = leaning(lean, sp.trunk_h * t, sp.trunk_h, o.neck);
        // (the wander: two slow waves across each other, nought at the foot and from `calm` up, level at both ends)
        let w = o.gnarl * (PI * (t / calm).min(1.0)).sin().powi(2);
        let p = UP * up + bow_dir * (out + w * (TAU * f1 * t + g1).sin()) + across * (w * (TAU * f2 * t + g2).sin());
        let r = if royal {
            // a column swelling in its middle, narrowing to 0.6 of its foot under the crownshaft (the 19 m model: 0.28 m
            // at 1.2 m, 0.35 at 4 to 5 m, 0.15 at its top)
            sp.trunk_r * (0.9 + o.swell * (PI * (0.1 + 0.75 * t)).sin() - o.taper * t.powf(2.5))
        } else {
            // slender, a little narrower under the crown (its foot swells by the species' flare: mesh.rs tubes)
            // (a swelling in its middle too, where one is set: none, as it was, adds nothing)
            sp.trunk_r * (1.06 + o.swell * (PI * (0.1 + 0.75 * t)).sin() - o.taper * t)
        };
        let dir = if i == 0 { UP } else { (p - nodes[i - 1].p).norm() };
        nodes.push(Node { p, parent: i as i32 - 1, dir, r, order: 0, limb: 0, scaffold: true });
    }
    let top = nodes[n].p;
    let r_top = nodes[n].r;
    // ---- the crown's foot
    let (foot, spear) = if royal {
        // the crownshaft: 0.19 of the stem's length (the model's 2.7 m on 12.5 m), as thick as the stem's top at its
        // foot, a little fuller, then narrowing to its neck, where the fronds leave it, and the spear
        let l = o.foot_len * sp.trunk_h;
        // (its buried foot well inside the stem, inside even the far stem's five faces, then out past the stem at its
        // top in a lip 2 cm deep: a clean line where they meet, not the two outlines crossing in a zigzag)
        let f: Vec<(f32, f32)> = [(-0.3, 0.72), (-0.008, 0.76), (0.0, 1.04), (0.04, 1.08), (0.25, 1.12), (0.5, 1.06), (0.7, 0.9), (0.85, 0.72), (0.95, 0.5), (1.0, 0.32)]
            .iter().map(|&(h, r)| (h * l, r * r_top * if h > 0.0 { o.foot_w } else { 1.0 })).collect();
        (f, Some((l, o.spear_len * sp.trunk_h, o.spear_w * r_top)))
    } else {
        // the knob of leaf bases: from the stem's top, out to 1.4 times its girth, closing over at its apex (out to twice
        // it, the knob was a ball 0.8 m across between thin stalks and read as a pineapple; the model's is hidden by the
        // stalks' clasping feet and the nuts)
        let f: Vec<(f32, f32)> = [(-0.35, 0.72), (-0.03, 0.76), (0.0, 1.05), (0.15, 1.25), (0.35, 1.4), (0.55, 1.42), (0.75, 1.3), (0.9, 1.0), (1.0, 0.55), (1.06, 0.0)]
            .iter().map(|&(h, r)| (h * o.foot_len, r * r_top * if h > 0.0 { o.foot_w } else { 1.0 })).collect();
        (f, None)
    };
    let mut pl = Palm { stem: Tree { nodes: Vec::new(), kids: Vec::new(), lobes: Vec::new(), crown_c: top, crown_r: UP, limbs: 1 }, o: *o,
        roots: Vec::new(), royal, fronds: Vec::new(), top, foot, spear, nuts: Vec::new(), bunches: Vec::new() };
    // ---- the fronds, youngest first, on the golden angle, each from the crown's foot
    let f = sp.limbs;
    let az0 = rng.range(0.0, TAU);
    let shaft_l = if royal { o.foot_len * sp.trunk_h } else { o.foot_len };
    let (flen, freach) = if royal { (kit.num("frond_len", 0), kit.num("frond_reach", 0)) } else { (1.0, 1.0) };
    // (the royal's dying fronds, as the 11 m model hangs its: a yellowing one and a dead grey one baked flat from it
    // (palmkit.py), their reach their own; theirs measured on that model, the rest scaled to this palm's frond)
    let (slen, sreach) = if royal { (kit.num("semi_len", 0), kit.num("semi_reach", 0)) } else { (1.0, 1.0) };
    let (dlen, dreach) = if royal { (kit.num("dead_len", 0), kit.num("dead_reach", 0)) } else { (1.0, 1.0) };
    for i in 0..f {
        let a = i as f32 / (f - 1) as f32;
        let az = az0 + i as f32 * GOLDEN + rng.range(-o.scatter, o.scatter);
        let head = v3(az.cos(), 0.0, az.sin());
        let side = v3(-head.z, 0.0, head.x);
        let dead = i + o.dead >= f;
        let semi = royal && !dead && i + o.dead + o.semi >= f;
        let (elev, bend, len) = if royal && (dead || semi) {
            // (the 11 m model's four oldest: leaving the crownshaft at 66 to 68 degrees up and hanging at the tip 71 to
            // 81 down against the stem, the dead one steepest, as long as the live ones)
            // (the older, the lower: the oldest yellowing one at -76, each younger 4 degrees higher)
            let tip: f32 = if dead { -80.0 } else { -76.0 + 4.0 * (f - 1 - o.dead - i) as f32 };
            let e = (if dead { 64.0f32 } else { 67.0 }).to_radians() + rng.range(-0.06, 0.06);
            (e, e - tip.to_radians() + rng.range(-0.08, 0.08), sp.limb_len * rng.range(0.9, 1.0))
        } else if royal {
            ((o.rise - (o.rise - o.fall) * a.powf(1.1)).to_radians() + rng.range(-0.08, 0.08),
             sp.droop * (0.6 + 0.6 * a) * rng.range(0.9, 1.1),
             sp.limb_len * (0.5 + 0.5 * ((a + 0.1) * 3.0).min(1.0)) * rng.range(0.93, 1.05))
        } else if dead {
            ((-72.0f32).to_radians() + rng.range(-0.1, 0.1), 0.15, sp.limb_len * 0.8)
        } else {
            ((o.rise - (o.rise - o.fall) * a.powf(1.05)).to_radians() + rng.range(-0.08, 0.08),
             sp.droop * (0.55 + 0.75 * a) * rng.range(0.85, 1.15),
             sp.limb_len * (0.42 + 0.58 * ((a + 0.06) * 2.6).min(1.0)) * rng.range(0.92, 1.06))
        };
        // its foot: on the crown's foot, the young high, the old low; set into it, so the stalk grows out of it (the
        // royal palm's from the crownshaft's narrowing top, its clean green column below them all)
        let h = if royal { shaft_l * (0.97 - 0.2 * a) } else if dead { 0.1 * o.foot_len } else { (0.98 - 0.8 * a) * o.foot_len };
        // (the royal's dying fronds the oldest, lowest of all: `a` is 1 or nearly at the end of the spiral already)
        let base = top + UP * h + head * (pl.foot_r(h) * if royal { 0.55 } else { 0.5 });
        let (width, stalk, r0) = if royal {
            let (kl, kr) = if dead { (dlen, dreach) } else if semi { (slen, sreach) } else { (flen, freach) };
            (len * kr / kl * o.leaflet, len * o.stalk, o.stalk_r * (len / sp.limb_len).sqrt())
        } else {
            (sp.card * (len / sp.limb_len).sqrt() * if dead { 0.7 } else { 1.0 }, len * o.stalk, o.stalk_r * (len / sp.limb_len).sqrt())
        };
        let curl = if royal && dead { 0.3 } else if semi { 0.35 } else { 1.3 };
        pl.fronds.push(Frond { base, head, side, len, elev, bend, width, stalk, r0, dead, semi, curl, var: rng.f(), limb: (i % 31) as u8 + 1, phase: rng.f() });
    }
    // ---- the coconuts: four bunches of the middle fronds' age, on stalks from between the fronds' feet, hanging
    if !royal {
        for b in 0..o.bunches {
            let fi = 9 + 4 * b;
            let az = az0 + (fi as f32 + 0.5) * GOLDEN;
            let head = v3(az.cos(), 0.0, az.sin());
            let h = 0.5 - 0.1 * b as f32;
            let from = top + UP * h + head * (pl.foot_r(h) * 0.6);
            let to = from + head * rng.range(0.12, 0.2) - UP * rng.range(0.12, 0.22);
            pl.bunches.push((from, to));
            let k = o.nuts_lo + rng.below(o.nuts_hi - o.nuts_lo + 1);
            let ns = o.nut_size;
            let green = b < o.green;
            for _ in 0..k {
                let o = rng.unit();
                let c = to + head * 0.06 + v3(o.x * 0.15, o.y * 0.13 - 0.1, o.z * 0.15);
                let hang = (c - to).norm();
                pl.nuts.push((c, rng.range(0.1 * ns, 0.125 * ns), hang, green));
            }
        }
    }
    // ---- the roots, after the stem's nodes: each a chain from the stem's foot (mesh.rs tubes starts a chain where a
    // node is not its parent's thickest), out from inside the swollen foot, along the soil and down into it
    // (as the royal palm model's: many short roots leaving the bole just above the soil; long ones leaving it higher
    // stood up round the foot as claws, thin arcs read as staples, ones sunk by their middle did not show at all, and
    // fat ones lying on the soil to a tip were a ring of grey spikes, thin ones (1 to 2.4 cm) on a low arch read as
    // sticks, and short ones diving into the soil as teeth. The model's own: 2 to 6 cm, hardly tapering, short, lying on
    // the soil, their ends blunt: mesh.rs tubes caps a chain with a point twice its girth long, so each root ends in a
    // short last step down to 0.4 of its girth, its point a stub)
    // (the royal palm's own fringe is the low roots of its mound, below: none here)
    let (h_lo, h_hi, reach, r_lo, r_hi) = if royal { (0.02, 0.05, (0.04, 0.22), 0.018, 0.03) } else { (0.018, 0.04, (0.03, 0.18), 0.014, 0.024) };
    // (the longest's reach as set, the shortest's with it; their girth)
    let (count, reach, r_lo, r_hi) = (o.roots, (reach.0 * (o.root_reach / reach.1), o.root_reach), r_lo * o.root_thick, r_hi * o.root_thick);
    for i in 0..count {
        let az = az0 + i as f32 * GOLDEN + rng.range(-0.2, 0.2);
        let d = v3(az.cos(), 0.0, az.sin());
        let h0 = rng.range(h_lo, h_hi);
        let rf = nodes[0].r * (1.0 + sp.flare * (-h0 / sp.flare_h).exp()) * 0.9;
        // (most short, a few long: the lengths of a root mat, not a ring of equal spokes)
        let out = reach.0 + (reach.1 - reach.0) * rng.f().powf(1.3);
        let r0 = rng.range(r_lo, r_hi);
        let bend = v3(-d.z, 0.0, d.x) * rng.range(-0.12, 0.12);
        // (a curve from the bole down onto the soil, half its girth in it, each turn of its nodes under 20 degrees where it
        // can be: mesh.rs tubes rings a sharper turn three times)
        let y = |t: f32| 0.5 * r0 + (h0 - 0.5 * r0).max(0.0) * (1.0 - t) * (1.0 - t);
        let at = |t: f32| d * (rf + out * t) + bend * (t * t) + UP * y(t);
        let (a0, a1, a2) = (at(0.0), at(0.5), at(1.0));
        let a3 = a2 + (a2 - a1).norm() * (0.3 * r0);
        pl.roots.push(vec![(a0, r0), (a1, 0.95 * r0), (a2, 0.9 * r0), (a3, 0.4 * r0)]);
    }
    // ---- the royal palm's root mound: the model's foot beside the game's (12 Dec 2026) showed a heap of some hundred
    // roots round the bole, leaving its lowest 0.4 m and reaching 0.7 m out over the soil, where the game had the flare
    // and a fringe of stubs. Sparse high roots stood up as claws (the first rings); dense, they make the mound. Each
    // leaves the bole aslant and comes down onto the soil in a fillet (steep at the bole, flat at its end: never an
    // arch over the ground), the high ones reaching furthest, a little sideways each, so they cross as the model's do;
    // the lowest lying short on the soil as the fringe did
    {
        for i in 0..o.mound {
            let az = az0 + 0.5 + i as f32 * GOLDEN + rng.range(-0.3, 0.3);
            // (leaving the bole where `az` says, but heading off the radial by up to 26 degrees: straight out they fanned
            // like fingers, where the model's cross one another)
            let at0 = v3(az.cos(), 0.0, az.sin());
            let turn = az + rng.range(-0.45, 0.45);
            let d = v3(turn.cos(), 0.0, turn.sin());
            let f = rng.f();
            let h0 = 0.03 + 0.39 * f.powf(1.5);
            let rf = nodes[0].r * (1.0 + sp.flare * (-h0 / sp.flare_h).exp()) * 0.85;
            let out = ((0.06 + 0.4 * rng.f() + 0.9 * (h0 - 0.03)) * o.mound_reach).min(0.75 * o.mound_reach);
            let foot = at0 * rf;
            // (as thick as the model's, 3 to 5 cm, thinning to 0.7 of that at the soil: at 2 to 3 cm they read as a ring of
            // sticks round the bole, a sea urchin; steep where they leave it; an S sideways, so they cross)
            let r0 = rng.range(0.028 * o.root_thick, 0.048 * o.root_thick);
            let side = v3(-d.z, 0.0, d.x);
            let (bend, wob) = (side * (out * rng.range(-0.35, 0.35)), side * (out * rng.range(-0.3, 0.3)));
            let y = |t: f32| 0.5 * r0 + (h0 - 0.5 * r0).max(0.0) * (1.0 - t).powf(2.4);
            let at = |t: f32| foot + d * (out * t) + bend * (t * t) + wob * (PI * t).sin() + UP * y(t);
            let (a0, a1, a2, a3) = (at(0.0), at(0.3), at(0.6), at(1.0));
            // (its end blunt, as the model's: a last short ring at 0.6 of its girth, and the cap's point no further on)
            let a4 = a3 + (a3 - a2).norm() * (0.25 * r0);
            pl.roots.push(vec![(a0, r0), (a1, 0.9 * r0), (a2, 0.8 * r0), (a3, 0.7 * r0), (a4, 0.6 * r0)]);
        }
    }
    let mut kids: Vec<Vec<u32>> = vec![Vec::new(); nodes.len()];
    for (i, nd) in nodes.iter().enumerate() { if nd.parent >= 0 { kids[nd.parent as usize].push(i as u32); } }
    // the crown's ellipsoid (for the lobes the tubes' shading asks after)
    let reach = sp.limb_len * 0.75;
    let crown_c = top + UP * (shaft_l * 0.6 + 0.4);
    let crown_r = v3(reach, sp.crown_hh, reach);
    pl.stem = Tree { nodes, kids, lobes: vec![Lobe { c: crown_c, r: crown_r }], crown_c, crown_r, limbs: (f.min(31) + 1) as u8 };
    pl
}

impl Frond {
    /** the rachis from its foot (s 0) to its tip (s 1): its point and direction at each of `ss` */
    fn rachis(&self, ss: &[f32]) -> Vec<(V3, V3)> {
        let dir = |s: f32| {
            let th = self.elev - self.bend * s.powf(self.curl);
            (self.head * th.cos() + UP * th.sin()).norm()
        };
        // (integrated finely, read at the steps asked for)
        let fine = 64;
        let mut pts = Vec::with_capacity(fine + 1);
        let mut p = self.base;
        pts.push(p);
        for j in 1..=fine {
            p += dir((j as f32 - 0.5) / fine as f32) * (self.len / fine as f32);
            pts.push(p);
        }
        ss.iter().map(|&s| {
            let x = (s.clamp(0.0, 1.0) * fine as f32).min(fine as f32 - 1e-4);
            let j = x as usize;
            (pts[j].lerp(pts[j + 1], x - j as f32), dir(s))
        }).collect()
    }
    /** the leaflets' reach at a share of the leafy part (coconut: short at the foot, longest at two fifths, short at
     *  the tip) */
    fn reach(&self, royal: bool, u: f32) -> f32 {
        // (the royal's picture holds its own leaflets' lengths, foot to tip)
        if royal { return self.width; }
        let f = if u < 0.8 { 0.6 + 0.4 * (PI * u / 0.8).sin() } else { 0.6 - 1.5 * (u - 0.8) };
        self.width * f
    }
}

/** a strip of quads: rows of `cols` vertices, joined row to row */
fn grid(m: &mut Mesh, row0: u32, rows: usize, cols: usize) {
    let c = cols as u32;
    for j in 0..rows as u32 - 1 {
        for k in 0..c - 1 {
            let a = row0 + j * c + k;
            let b = a + c;
            m.idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]);
        }
    }
}

/** a grid wound the other way round: for rings that turn the other way about their axis (the stalks, framed as
 *  mesh.rs frames a tube), so their faces turn outwards as every closed surface the game draws must (the bark is drawn
 *  one-sided: eden.rs's tubes face out) */
fn grid_rev(m: &mut Mesh, row0: u32, rows: usize, cols: usize) {
    let c = cols as u32;
    for j in 0..rows as u32 - 1 {
        for k in 0..c - 1 {
            let a = row0 + j * c + k;
            let b = a + c;
            m.idx.extend_from_slice(&[a, a + 1, b, a + 1, b + 1, b]);
        }
    }
}

/** how much of a frond's normal is the leaf's own facing (the rest the way out from the hub, `FROND_HUB` m over the
 *  crown's middle): see `fronds` */
const FROND_OWN: f32 = 0.4;
const FROND_HUB: f32 = 0.0;

/** the hub the fronds' normals lean out from: the crown's middle, the mean of the fronds' midpoints, raised `FROND_HUB` */
fn crown_hub(pl: &Palm) -> V3 {
    let mids: Vec<V3> = pl.fronds.iter().map(|f| f.rachis(&[0.5])[0].0).collect();
    mids.iter().fold(v3(0.0, 0.0, 0.0), |a, &b| a + b) * (1.0 / mids.len().max(1) as f32) + UP * FROND_HUB
}

/** the fronds' leafy parts as strips: `steps` rows along each (the coconut's more where its picture starts again),
 *  `mid` a middle column on each side (the leaflets' droop curved), every `every`th frond */
fn fronds(pl: &Palm, kit: &Kit, steps: usize, mid: bool, repeat: bool, every: usize, shade: &Shade, m: &mut Mesh) {
    let royal = pl.royal;
    let cols: &[f32] = if mid { &[0.0, 0.5, 1.0] } else { &[0.0, 1.0] };
    // the coconut's frond picture: its rachis across it at `rachis`, a side each way; run along the frond every 1.5 m
    // (as long as its photo is in metres), every other time the other way round, so one frond shows no repeat side by
    // side; the royal's whole frond once along, a band a side and rank
    // (its rachis a band either side of that: each half takes the whole band at its inner edge)
    let (rachis, rw) = if royal { (0.0, 0.0) } else { (kit.num("rachis", 0), kit.num("rachis", 1)) };
    let hub = crown_hub(pl);
    for (fi, f) in pl.fronds.iter().enumerate() {
        if every > 1 && (f.dead || fi % every != 0) { continue; }
        let s0 = if royal { f.stalk * 0.9 / f.len } else { f.stalk / f.len };
        // the rows: `steps` over the leafy part, and (coconut) one either side of each place the picture starts again
        // (off near, once along the whole frond: a leaflet's width there is under a pixel)
        let reps = if royal || !repeat { 1.0 } else { ((f.len - f.stalk) / 1.5).max(1.0) };
        let mut cuts: Vec<f32> = (0..=steps).map(|j| s0 + (1.0 - s0) * j as f32 / steps as f32).collect();
        if reps > 1.0 {
            let mut k = (f.phase).ceil() as i32;
            loop {
                let s = s0 + (1.0 - s0) * ((k as f32 - f.phase) / reps);
                if s >= 1.0 - 1e-3 { break; }
                if s > s0 + 1e-3 { cuts.push(s); cuts.push(s); }
                k += 1;
            }
            cuts.sort_by(f32::total_cmp);
        }
        let pts = f.rachis(&cuts);
        // (a rank: the side, its leaflets held up from level by `vee`, its region and where across it the rachis is)
        let ranks: Vec<(f32, f32, Rect)> = if royal && (f.dead || f.semi) {
            // (a dying frond's leaflets fall out of their ranks and hang straight down off the rachis, a fringe under
            // it, as on the 11 m model: one band a side, both ranks baked into it; `vee` here how far a side's splay
            // out from straight down)
            let k = if f.dead { "dead" } else { "semi" };
            let vee = if f.dead { 0.3 } else { 0.45 };
            vec![(1.0, vee, kit.region(&format!("{k}_L"))), (-1.0, vee, kit.region(&format!("{k}_R")))]
        } else if royal {
            vec![(1.0, 0.5, kit.region("frond_Lu")), (1.0, -0.42, kit.region("frond_Ld")), (-1.0, 0.5, kit.region("frond_Ru")), (-1.0, -0.42, kit.region("frond_Rd"))]
        } else {
            let r = kit.region(if f.dead { "dead" } else { "frond" });
            vec![(1.0, 0.06, r), (-1.0, 0.06, r)]
        };
        for &(sig, vee, reg) in &ranks {
            let row0 = m.pos.len() as u32;
            let mut rows = 0;
            for (j, &(p, t)) in pts.iter().enumerate() {
                let s = cuts[j];
                let u = (s - s0) / (1.0 - s0);
                // (where along the picture: the coconut's repeats; at a doubled cut the first row ends one run, the
                // second starts the next)
                let (px, flip) = if royal { (s, false) } else if reps <= 1.0 { (u, false) } else {
                    let x = f.phase + u * reps;
                    let (k, fr) = if j + 1 < cuts.len() && cuts[j + 1] == s { (x.round() - 1.0, 1.0) }
                        else if j > 0 && cuts[j - 1] == s { (x.round(), 0.0) }
                        else { (x.floor(), x - x.floor()) };
                    (fr, (k as i32).rem_euclid(2) == 1)
                };
                let face = f.side.cross(t).norm();
                let face = if face.y < 0.0 { -face } else { face };
                let dying = royal && (f.dead || f.semi);
                let out = if dying { (f.side * (sig * vee) - UP).norm() } else { (f.side * (sig * vee.cos()) + face * vee.sin()).norm() };
                let hang = if f.dead && !royal { 0.05 } else if dying { 0.08 } else if royal { 0.35 + 0.35 * s } else { 0.62 + 0.7 * s } * pl.o.hang;
                // (the coconut's leaflets lean on toward the tip: the picture's square to the rachis, the strip sheared)
                let lean = if royal { 0.0 } else { 0.35 };
                let nrm = if dying {
                    // (the fringe's face: across it, out from the stem)
                    let n = t.cross(out).norm();
                    let o = v3(p.x - pl.top.x, 0.0, p.z - pl.top.z);
                    if n.dot(o) < 0.0 { -n } else { n }
                } else {
                    let n = face * vee.cos() - f.side * (sig * vee.sin());
                    let n = if n.y < 0.0 { -n } else { n };
                    (n + UP * 0.35).norm()
                };
                let w = f.reach(royal, u);
                let ex = shade.exposure(p, 0.07);
                for &c in cols {
                    let q = p + out * (w * c) + t * (lean * w * c) - UP * (w * hang * c * c);
                    m.pos.push(q);
                    // (the crown shaded as one body: the leaf's own facing (always up: the game's leaves take one normal
                    // for both sides) leant towards the way out from the crown's hub. With the facing alone 82 to 93%
                    // of the vertices faced up against 25 to 54% of Eden's leaves, and a high sun lit every frond on
                    // both sides alike: the crown pale and flat next to the trees round it, 12 Dec 2026. Now the
                    // rising fronds face the sky and the hanging halves and lowest fronds turn out and down, the
                    // crown's underside in its own shade as a real one is at noon)
                    m.nrm.push((nrm * FROND_OWN + (q - hub).norm() * (1.0 - FROND_OWN)).norm());
                    let side = if flip { -sig } else { sig };
                    let across = if royal { c } else if side > 0.0 { rachis - rw + (1.0 - rachis + rw) * c } else { (rachis + rw) * (1.0 - c) };
                    m.uv.push(reg.at(px, across));
                    m.card.push(p);
                    m.rank.push(0.0);
                    m.a.push([ex, f.var, (f.limb | KIND_PALM) as f32]);
                    piv(m, p, f.base);
                }
                rows += 1;
            }
            // (no quads across a cut: the rows either side of it are their own runs)
            let nc = cols.len() as u32;
            for j in 0..rows - 1 {
                if cuts[j + 1] == cuts[j] { continue; }
                for k in 0..nc - 1 {
                    let a = row0 + j as u32 * nc + k;
                    let b = a + nc;
                    m.idx.extend_from_slice(&[a, b, a + 1, a + 1, b, b + 1]);
                }
            }
        }
        m.cards += 1;
    }
}

/** a tube in the crown's mesh, along `pts` (point, direction), its radius at each, on a strip of the atlas laid along x
 *  (its picture's length along the tube, round it across), swung with `limb` (0: held still, rank -1) */
fn stalk_tube(m: &mut Mesh, pts: &[(V3, V3)], r: &[f32], sides: usize, reg: Rect, limb: u8, ex: f32, var: f32, base: Option<V3>) {
    let row0 = m.pos.len() as u32;
    let mut nrm_prev = pts[0].1.perp();
    let mut along = 0.0;
    let total: f32 = pts.windows(2).map(|w| (w[1].0 - w[0].0).len()).sum::<f32>().max(1e-4);
    for (j, &(p, t)) in pts.iter().enumerate() {
        if j > 0 { along += (p - pts[j - 1].0).len(); }
        nrm_prev = (nrm_prev - t * nrm_prev.dot(t)).norm();
        let bin = t.cross(nrm_prev);
        for k in 0..=sides {
            let a = k as f32 / sides as f32 * TAU;
            let d = nrm_prev * a.cos() + bin * a.sin();
            m.pos.push(p + d * r[j]);
            m.nrm.push(d);
            m.uv.push(reg.at(along / total, k as f32 / sides as f32));
            m.card.push(p);
            m.rank.push(if limb > 0 { 0.0 } else { -1.0 / 32767.0 });
            m.a.push([ex, var, (if base.is_some() { limb | KIND_PALM } else { limb }) as f32]);
            if let Some(b) = base { piv(m, p, b); }
        }
    }
    grid_rev(m, row0, pts.len(), sides + 1);
}

/** a frond's vertex just pushed (its card's centre `p`): the way from there to where the frond is attached, `base`, in
 *  `Mesh::piv`'s 5 cm steps (the vertices pushed before it without one get none). The game turns the frond, its stalk
 *  and its rib whole about that point in the wind (Kobina, 12 Dec 2026: "fronds just move left, right, up, down
 *  depending on wind speed and direction, with their stalk fixated where it's attached") */
fn piv(m: &mut Mesh, p: V3, base: V3) {
    m.piv.resize(m.pos.len() - 1, [0; 3]);
    let d = base - p;
    let q = |x: f32| (x / 0.05).round().clamp(-127.0, 127.0) as i8;
    m.piv.push([q(d.x), q(d.y), q(d.z)]);
}

/** the fronds' bare stalks, from inside the crown's foot out to where the leaflets start */
fn stalks(pl: &Palm, kit: &Kit, steps: usize, sides: usize, shade: &Shade, m: &mut Mesh) {
    for f in &pl.fronds {
        // (the royal's dying fronds in their own stalks' colour: the 11 m model's yellow and grey ones)
        let reg = kit.region(if pl.royal && f.dead { "stalk_dead" } else if pl.royal && f.semi { "stalk_semi" } else { "stalk" });
        let s1 = f.stalk / f.len;
        // (from a little inside the foot: back along its first direction)
        let ss: Vec<f32> = (0..=steps).map(|j| s1 * j as f32 / steps as f32).collect();
        let mut pts = f.rachis(&ss);
        pts[0].0 = pts[0].0 - pts[0].1 * (f.r0 * 1.5);
        // (wide where it clasps the crown, narrowing to the rachis)
        let r: Vec<f32> = ss.iter().map(|&s| f.r0 * (1.0 - 0.6 * smoothstep(0.0, 0.45 * s1, s))).collect();
        let ex = shade.exposure(pts[pts.len() - 1].0, 0.07);
        stalk_tube(m, &pts, &r, sides, reg, f.limb, ex, f.var, Some(f.base));
    }
}

/** the coconut's rachises as ribs, from the stalk's end to the frond's tip, `sides` round, `steps` long, in the
 *  frond picture's own rachis colour. The picture's rachis is a flat band where the two halves meet: from under the
 *  crown, seen aslant, it read as a pale strip edged with the leaflets' dark bases, a zip along every frond (12 Dec
 *  2026); a real rachis is a rib, a ridge on top and a keel below */
fn ribs(pl: &Palm, kit: &Kit, steps: usize, sides: usize, shade: &Shade, m: &mut Mesh) {
    let col = kit.num("rachis", 0);
    let hub = crown_hub(pl);
    for f in &pl.fronds {
        let reg = kit.region(if f.dead { "dead" } else { "frond" });
        let s1 = f.stalk / f.len;
        let ss: Vec<f32> = (0..=steps).map(|j| s1 + (0.98 - s1) * j as f32 / steps as f32).collect();
        let pts = f.rachis(&ss);
        // (the stalk's girth where it ends, 0.4 of its foot's, to a point at the tip)
        let r: Vec<f32> = ss.iter().map(|&s| f.r0 * (0.4 - 0.38 * ((s - s1) / (0.98 - s1)).powf(0.8))).collect();
        let ex = shade.exposure(pts[pts.len() / 2].0, 0.07);
        let row0 = m.pos.len() as u32;
        let mut side = pts[0].1.perp();
        for (j, &(p, t)) in pts.iter().enumerate() {
            side = (side - t * side.dot(t)).norm();
            let bin = t.cross(side);
            let u = j as f32 / steps as f32;
            // (shaded as its frond is, the leaves' facing leant out from the hub, a little round: on its own round
            // normals it faced away from the sun from below and read as a black stick among the lit leaflets)
            let face = { let n = f.side.cross(t).norm(); let n = if n.y < 0.0 { -n } else { n }; (n + UP * 0.35).norm() };
            let leafn = (face * FROND_OWN + (p - hub).norm() * (1.0 - FROND_OWN)).norm();
            for k in 0..=sides {
                let a = k as f32 / sides as f32 * TAU;
                let d = side * a.cos() + bin * a.sin();
                m.pos.push(p + d * r[j]);
                m.nrm.push((leafn * 0.75 + d * 0.25).norm());
                m.uv.push(reg.at(u, col));
                m.card.push(p);
                m.rank.push(if f.limb > 0 { 0.0 } else { -1.0 / 32767.0 });
                m.a.push([ex, f.var, (f.limb | KIND_PALM) as f32]);
                piv(m, p, f.base);
            }
        }
        grid_rev(m, row0, pts.len(), sides + 1);
    }
}

/** the crown's foot, a body of revolution, `sides` round: the coconut's knob (its boots' picture once round and
 *  once up), the royal palm's crownshaft and spear (their strip along them, once round) */
/** the heights of the crown foot's rings: `rows` spans evenly from its foot to its top, and a ring at the knots of
 *  its outline where it steps out past the stem's top (`all`: at every knot), close pairs merged */
fn foot_heights(f: &[(f32, f32)], rows: usize, all: bool) -> Vec<f32> {
    let (h0, h1) = (f[0].0, f[f.len() - 1].0);
    let knots = f.iter().map(|k| k.0).filter(|&h| all || h <= 0.05 * (h1 - h0));
    let mut hs: Vec<f32> = (0..=rows).map(|j| h0 + (h1 - h0) * j as f32 / rows as f32).chain(knots).collect();
    hs.sort_by(|a, b| a.partial_cmp(b).unwrap());
    // (a knot is never merged away: the royal's lip under its crownshaft, 5 cm below a knot, was, and the crownshaft
    // came down to the stem as a cone 33 cm tall, crossing the stem's faces in a yellow zigzag)
    let gap = 0.15 * (h1 - h0) / rows as f32;
    let is_knot = |h: f32| f.iter().any(|k| (k.0 - h).abs() < 1e-5);
    let mut out: Vec<f32> = Vec::with_capacity(hs.len());
    for h in hs {
        let knot = is_knot(h);
        match out.last_mut() {
            Some(l) if h - *l < 1e-5 => {}
            Some(l) if h - *l < gap && !(knot && is_knot(*l)) => { if knot { *l = h; } }
            _ => out.push(h),
        }
    }
    out
}

fn crown_foot(pl: &Palm, kit: &Kit, sides: usize, rows: usize, all: bool, shade: &Shade, m: &mut Mesh) {
    let f = &pl.foot;
    let (h0, h1) = (f[0].0, f[f.len() - 1].0);
    let hs = foot_heights(f, rows, all);
    let ex = shade.exposure(pl.top + UP * (h1 * 0.6), 0.07);
    let ring = |m: &mut Mesh, h: f32, r: f32, slope: f32, uvy: &dyn Fn(f32) -> [f32; 2]| {
        for k in 0..=sides {
            let a = k as f32 / sides as f32 * TAU;
            let o = v3(a.cos(), 0.0, a.sin());
            m.pos.push(pl.top + UP * h + o * r);
            m.nrm.push((o + UP * slope).norm());
            m.uv.push(uvy(k as f32 / sides as f32));
            m.card.push(pl.top + UP * h);
            m.rank.push(-1.0 / 32767.0);
            m.a.push([ex, 0.5, 0.0]);
        }
    };
    let slope = |h: f32| { let e = 0.02; (pl.foot_r(h - e) - pl.foot_r(h + e)) / (2.0 * e) };
    if pl.royal {
        let reg = kit.region("shaft");
        let (v0, vm, ml) = (kit.num("shaft_v", 0), kit.num("shaft_v", 1), kit.num("shaft_len", 0));
        // (the model's strip: its v at the crownshaft's foot and a metre's worth up, the model's crownshaft 2.7 m)
        let len = h1;
        let vat = |h: f32| (v0 + h.max(0.0) / len * ml * vm).clamp(0.0, 1.0);
        let row0 = m.pos.len() as u32;
        for &h in &hs {
            let x = vat(h);
            ring(m, h, pl.foot_r(h), slope(h), &|s| reg.at(x, s));
        }
        grid(m, row0, hs.len(), sides + 1);
        // the spear: from the crownshaft's neck up, a slim cone, the strip's rest along it
        if let Some((sh, sl, sr)) = pl.spear {
            let row0 = m.pos.len() as u32;
            let k = 3;
            for j in 0..=k {
                let t = j as f32 / k as f32;
                let h = sh - 0.05 + sl * t;
                let x = (vat(sh) + (0.98 - vat(sh)) * t).min(0.98);
                ring(m, h, sr * (1.0 - 0.9 * t.powf(0.8)), 0.1, &|s| reg.at(x, s));
            }
            grid(m, row0, k + 1, sides + 1);
        }
    } else {
        // the knob: the boots' picture once round and once up (three round and twice up made the leaf bases 5 cm across,
        // a pineapple's scales: a real knob's are a hand or two wide); it stands in the crown's shade, darker than its own
        // exposure says
        let reg = kit.region("boot");
        let (ru, rv) = (1usize, 1usize);
        let ex = ex * 0.75;
        let per = (sides / ru).max(2);
        for b in 0..rv {
            let (lo, hi) = (h0 + (h1 - h0) * b as f32 / rv as f32, h0 + (h1 - h0) * (b + 1) as f32 / rv as f32);
            // (the rings' heights split where the picture repeats up, each repeat's run its own)
            let mut hb: Vec<f32> = hs.iter().copied().filter(|&h| h >= lo && h <= hi).collect();
            if hb.first() != Some(&lo) { hb.insert(0, lo); }
            if hb.last() != Some(&hi) { hb.push(hi); }
            for a in 0..ru {
                let row0 = m.pos.len() as u32;
                for &h in &hb {
                    let t = (h - lo) / (hi - lo);
                    let r = pl.foot_r(h);
                    for k in 0..=per {
                        let s = k as f32 / per as f32;
                        let ang = (a as f32 + s) / ru as f32 * TAU;
                        let o = v3(ang.cos(), 0.0, ang.sin());
                        m.pos.push(pl.top + UP * h + o * r);
                        m.nrm.push((o + UP * slope(h)).norm());
                        m.uv.push(reg.at(s, t));
                        m.card.push(pl.top + UP * h);
                        m.rank.push(-1.0 / 32767.0);
                        m.a.push([ex, 0.5, 0.0]);
                    }
                }
                grid(m, row0, hb.len(), per + 1);
            }
        }
    }
}

/** the coconuts on their bunches' stalks: rounded, a little long, hanging; their skin the green coconut's or the
 *  model's yellow */
fn nuts(pl: &Palm, kit: &Kit, lon: usize, lat: usize, every: usize, stalk_sides: usize, shade: &Shade, m: &mut Mesh) {
    if pl.nuts.is_empty() { return; }
    let (green, yellow, st) = (kit.region("nut_green"), kit.region("nut_yellow"), kit.region("stalk"));
    for &(a, b) in &pl.bunches {
        if stalk_sides > 0 {
            let d = (b - a).norm();
            stalk_tube(m, &[(a, d), (a.lerp(b, 0.5), d), (b, (d - UP * 0.5).norm())], &[0.035, 0.03, 0.025], stalk_sides, st, 0, 0.6, 0.5, None);
        }
    }
    for &(c, r, hang, g) in pl.nuts.iter().step_by(every) {
        // (the fewer, the larger: a bunch as much of a mass far off as near)
        let r = r * (every as f32).sqrt().min(1.3);
        let reg = if g { green } else { yellow };
        let ex = 0.25 + 0.75 * shade.exposure(c, 0.07);
        let base = m.pos.len() as u32;
        let (x, z) = (hang.perp(), hang.cross(hang.perp()));
        for i in 0..=lat {
            let th = i as f32 / lat as f32 * PI;
            for k in 0..=lon {
                let ph = k as f32 / lon as f32 * TAU;
                // (a nut: 1.2 times as long as it is round, three faint sides)
                let rr = r * (1.0 + 0.06 * (3.0 * ph).cos() * th.sin());
                let o = x * (th.sin() * ph.cos()) + z * (th.sin() * ph.sin()) + hang * (th.cos() * 1.2);
                m.pos.push(c + o * rr);
                m.nrm.push(o.norm());
                // (the skin's middle: the picture's top and bottom rows are the model's seams)
                m.uv.push(reg.at(k as f32 / lon as f32, 0.9 - 0.8 * i as f32 / lat as f32));
                m.card.push(c);
                m.rank.push(-1.0 / 32767.0);
                m.a.push([ex, 0.5, 0.0]);
            }
        }
        grid(m, base, lat + 1, lon + 1);
    }
}

/** the stem's tubes (mesh.rs `tubes`, the old trees' builder) turned outwards: mesh.rs winds its rings inwards, and the
 *  bark is drawn one-sided, so a palm's stem, its roots and its cap were drawn inside out, the near wall gone (the
 *  crownshaft's foot, inside the stem, seen through it from under the crown: 12 Dec 2026). eden.rs's tubes face out. */
/** the roots as tubes into a trunk mesh (one of mesh.rs `tubes`' after `outward`: the same attributes, faces out), a
 *  ring at each of a root's points and a short blunt cap. Not as the stem's side chains: mesh.rs tubes starts a side
 *  chain at its parent, the stem's axis at the soil, and rings the turn where the root leaves the bole three times,
 *  inside the wood, so a root cost 52 to 76 triangles where its own rings ask 21 to 36 (12 Dec 2026, measured: the
 *  roots were 1,660 of the coconut's 1,884 near-trunk triangles, drawn with the crown out to ~110 m) */
pub fn root_tubes(pl: &Palm, m: &mut Mesh, sides: fn(f32) -> usize, tile: f32, shade: &Shade) {
    for root in &pl.roots {
        let r_start = root[0].1;
        let sides = sides(r_start).max(3);
        let urep = (TAU * r_start / tile).round().max(1.0);
        let row0 = m.pos.len() as u32;
        let mut side = (root[1].0 - root[0].0).norm().perp();
        let mut along = 0.0;
        for (j, &(p, r)) in root.iter().enumerate() {
            if j > 0 { along += (p - root[j - 1].0).len(); }
            let t = if j == 0 { (root[1].0 - p).norm() } else if j + 1 == root.len() { (p - root[j - 1].0).norm() } else { (root[j + 1].0 - root[j - 1].0).norm() };
            side = (side - t * side.dot(t)).norm();
            let bin = t.cross(side);
            // (as mesh.rs tubes shades its rings: darker at the soil and in the crown's shade)
            let ao = (0.6 + 0.4 * smoothstep(-0.3, 1.6, p.y)) * (0.55 + 0.45 * shade.exposure(p, 0.06));
            for k in 0..=sides {
                let a = k as f32 / sides as f32 * TAU;
                let d = side * a.cos() + bin * a.sin();
                m.pos.push(p + d * r);
                m.nrm.push(d);
                m.uv.push([k as f32 / sides as f32 * urep, along / tile]);
                m.a.push([ao, 0.0, urep]);
            }
        }
        grid_rev(m, row0, root.len(), sides + 1);
        // (its end: a low point, 0.6 of the last ring's radius past it)
        let n = root.len();
        let (p, r) = root[n - 1];
        let t = (p - root[n - 2].0).norm();
        let tip = m.pos.len() as u32;
        m.pos.push(p + t * (r * 0.6));
        m.nrm.push(t);
        m.uv.push([0.5 * urep, (along + r * 0.6) / tile]);
        m.a.push([0.9 * (0.6 + 0.4 * smoothstep(-0.3, 1.6, p.y)), 0.0, urep]);
        let last = row0 + (n as u32 - 1) * (sides as u32 + 1);
        for k in 0..sides as u32 { m.idx.extend_from_slice(&[last + k, last + k + 1, tip]); }
    }
}

pub fn outward(m: &mut Mesh) {
    for t in m.idx.chunks_exact_mut(3) { t.swap(1, 2); }
}

/** a palm's stem and roots: their bark runs in rings round them (the leaf scars), so the game's anti-tiling shifts its
 *  picture round them only, never up or down, which laid rings over rings at other heights and read as pale doubled
 *  stripes (Kobina, 12 Dec 2026: "the barks look like shit"). Marked in the tube's wraps, + 0.5 (pack.rs `tube`) */
pub fn ringed(m: &mut Mesh) {
    for a in m.a.iter_mut() { a[2] = a[2].floor() + 0.5; }
}

/** a palm's crown at its three levels (near, middle, far), and the points the stem's shading is taken from */
pub fn crowns(pl: &Palm, kit: &Kit) -> (Mesh, Mesh, Mesh, Shade) {
    let tips: Vec<V3> = pl.fronds.iter().flat_map(|f| f.rachis(&[0.2, 0.4, 0.6, 0.8, 1.0]).into_iter().map(|(p, _)| p)).collect();
    let shade = Shade::new(&tips);
    let o = &pl.o;
    let mut near = Mesh::default();
    fronds(pl, kit, o.rows[0], true, true, 1, &shade, &mut near);
    stalks(pl, kit, 3, o.stalk_sides, &shade, &mut near);
    if !pl.royal { ribs(pl, kit, 5, 3, &shade, &mut near); }
    crown_foot(pl, kit, o.foot_sides, 8, true, &shade, &mut near);
    nuts(pl, kit, o.nut_sides, (o.nut_sides / 2).max(2), 1, 4, &shade, &mut near);
    let mut mid = Mesh::default();
    fronds(pl, kit, o.rows[1], false, false, 1, &shade, &mut mid);
    stalks(pl, kit, 1, 3, &shade, &mut mid);
    crown_foot(pl, kit, 6, 4, false, &shade, &mut mid);
    nuts(pl, kit, 4, 2, 2, 0, &shade, &mut mid);
    let mut far = Mesh::default();
    fronds(pl, kit, o.rows[2], false, false, o.far_every, &shade, &mut far);
    crown_foot(pl, kit, 5, 2, false, &shade, &mut far);
    (near, mid, far, shade)
}

/** a palm's stem at the game's three levels (near, middle, far), its roots in the near and middle ones, faces out,
 *  its bark ringed (the bake's palm branch, and the playground's palms: one path). The near one the game does not
 *  draw; the middle one is drawn close up as well */
pub fn trunks(pl: &Palm, kit: &Kit, shade: &Shade) -> (Mesh, Mesh, Mesh) {
    use crate::mesh::{tubes, Lod};
    let o = &pl.o;
    let sp = &o.sp;
    let tile = if o.tile > 0.0 { o.tile } else { kit.tile };
    // (its stem, every node kept; its roots after it, by `root_tubes` (as side chains each cost twice its own rings),
    // on few sides, three where thinner than 2 cm, and not at all far off)
    let mut tn = tubes(&pl.stem, sp, &Lod { min_r: 0.0, stride: 1, sides: |r| if r < 0.08 { 6 } else { 14 }, tile }, shade);
    // (12 round: the game draws this one close up as well, and on 9 the bark's shading broke at every side, a chevron a
    // ring looking up the stem (Kobina's shot, 12 Dec 2026). The sides as set: a fn pointer takes no capture, so the
    // count is chosen from a table)
    let mut tm = tubes(&pl.stem, sp, &Lod { min_r: 0.0, stride: 1, sides: SIDES[o.stem_sides[0].clamp(3, 24) - 3], tile }, shade);
    let mut tf = tubes(&pl.stem, sp, &Lod { min_r: 0.06, stride: 4, sides: FAR_SIDES[o.stem_sides[1].clamp(3, 12) - 3], tile }, shade);
    for m in [&mut tn, &mut tm, &mut tf] { outward(m); }
    root_tubes(pl, &mut tn, |r| if r < 0.03 { 5 } else { 6 }, tile, shade);
    root_tubes(pl, &mut tm, |r| if r < 0.02 { 3 } else { 4 }, tile, shade);
    for m in [&mut tn, &mut tm, &mut tf] { ringed(m); }
    (tn, tm, tf)
}

/** the middle stem's sides by count (3 to 24), 4 where thinner than 4 cm (the crownshaft's spear) */
macro_rules! sides_table {
    ($($n:literal),*) => { [$( { fn s(r: f32) -> usize { if r < 0.04 && $n > 4 { 4 } else { $n } } s as fn(f32) -> usize } ),*] };
}
const SIDES: [fn(f32) -> usize; 22] = sides_table!(3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24);
/** the far stem's (3 to 12) */
macro_rules! far_table {
    ($($n:literal),*) => { [$( { fn s(_: f32) -> usize { $n } s as fn(f32) -> usize } ),*] };
}
const FAR_SIDES: [fn(f32) -> usize; 10] = far_table!(3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
