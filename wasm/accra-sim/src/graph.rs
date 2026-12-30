//! The lane graph (pipeline traffic.py -> traffic.bin): nodes, road sections between them with their lanes, widths,
//! sidewalks and signals, their centre lines, and the grids everything near the camera is found through.
//!
//! A directed edge is `e * 2 + d`: d = 0 travels from the section's first point to its last, d = 1 back. Distances
//! along a directed edge start where it is entered.

use crate::util::NONE;

pub const F_ONEWAY: u8 = 1;
pub const F_ROUNDABOUT: u8 = 2;
pub const F_DECK: u8 = 4;
pub const F_HIGH: u8 = 8;
pub const F_PAVED: u8 = 16;
pub const F_STUB: u8 = 32;
pub const F_KERB_L: u8 = 64;
pub const F_KERB_R: u8 = 128;

pub const NO_SIG: u16 = 0xFFFF;
/// an edge whose height profile has been asked of the host and not yet come
pub const PENDING: u32 = u32::MAX - 1;
/// metres between the stations of a height profile, and the floats the profiles of the roads in use may take
pub const PSTEP: f32 = 4.0;
/// metres between the stations of a road through a level crossing (Graph::fine): the crossing's table is 2.4 m across
/// its top with a ramp of 5 m each side, which stations 4 m apart cut into a hump that wheels sink into and feet go
/// through; a road longer than PSTEP_FINE x FINE_MAX stations takes its length over FINE_MAX
pub const PSTEP_FINE: f32 = 1.0;
const FINE_MAX: f32 = 1300.0;
/// a raised sidewalk's top over the road, the ground the road lies on (m): src/gen/roadKinds.ts SIDEWALK_UP, under the
/// kerb's 0.15
pub const SIDEWALK_UP: f32 = 0.13;
const PROF_FLOATS: usize = 1_200_000;
/// the room beside a road (walkroom.bin): its step (m), and what stands for "nothing within reach" (m)
pub const ROOM_UNIT: f32 = 0.05;
pub const ROOM_OPEN: f32 = 12.75;
/// steepest a road's surface may be across it, from its centre line to an edge sample (a hillside's cross slope): a
/// steeper sample is off the road, over a step it does not share (the wall of a cutting it runs beside or in, an
/// embankment's face), and that side takes the other side's slope (the road a plane), or none if both are steeper.
/// Without it a car beside the Ako Adjei cutting rode half the wall's 6 m down into it, and one in the cutting half of
/// it up
const CROSS_MAX: f32 = 0.12;
/// cells of the edge and bird grids, and of the grid of standing spots (m)
pub const CELL: f32 = 128.0;
/// a squeeze's samples are this far apart along a road (m)
pub const SQ: f32 = 6.0;
/// (in `esq`) worked out, and there is none
pub const NO_SQ: u32 = u32::MAX - 2;
const SQ_FLOATS: usize = 1 << 16;
/// lanes pressed closer together than this (m, middle to middle) are one file of vehicles
pub const TIGHT: f32 = 2.5;
pub const SCELL: f32 = 64.0;

/// how far a curve rounding a centre line's corner may run from the corner (m)
const CORNER_OFF: f32 = 0.4;

/// the half-length of a corner's curve: `c` the cosine of its turn, `la` and `lb` the pieces either side (m). The
/// curve's middle is d/2 sin(turn/2) from the corner
#[inline]
fn corner_d(c: f32, la: f32, lb: f32) -> f32 {
    let half_sin = ((1.0 - c.clamp(-1.0, 1.0)) * 0.5).max(0.0).sqrt();
    let d = la.min(lb) * 0.5;
    if half_sin * d > 2.0 * CORNER_OFF { 2.0 * CORNER_OFF / half_sin } else { d }
}

/// on a corner's curve at t (0..1): the corner (cx, cy), the way in (ax, ay) and out (bx, by), the half-length d.
/// The quadratic from the corner less d of the way in to the corner plus d of the way out: at t its point is the corner
/// plus d (-(1-t)^2 in + t^2 out), its direction (1-t) in + t out
#[inline]
fn corner(cx: f32, cy: f32, ax: f32, ay: f32, bx: f32, by: f32, d: f32, t: f32) -> At {
    let (a, b) = ((1.0 - t) * (1.0 - t), t * t);
    let (tx, ty) = ((1.0 - t) * ax + t * bx, (1.0 - t) * ay + t * by);
    let l = (tx * tx + ty * ty).sqrt().max(1e-6);
    At { x: cx + d * (b * bx - a * ax), y: cy + d * (b * by - a * ay), z: f32::NAN, tx: tx / l, ty: ty / l, slope: 0.0 }
}

/// a point on a centre line
#[derive(Clone, Copy, Default)]
pub struct At {
    pub x: f32,
    pub y: f32,
    /// the surface's height there, NaN while the road's height profile has not come (`Graph::z_at`)
    pub z: f32,
    /// unit direction of travel (east, north) and the climb (rise over run)
    pub tx: f32,
    pub ty: f32,
    pub slope: f32,
}

#[derive(Default, Clone)]
pub struct Grid {
    pub x0: f32,
    pub y0: f32,
    pub cell: f32,
    pub w: usize,
    pub h: usize,
    pub start: Vec<u32>,
    pub items: Vec<u32>,
}

impl Grid {
    #[inline]
    pub fn col(&self, x: f32) -> usize {
        (((x - self.x0) / self.cell) as isize).clamp(0, self.w as isize - 1) as usize
    }
    #[inline]
    pub fn row(&self, y: f32) -> usize {
        (((y - self.y0) / self.cell) as isize).clamp(0, self.h as isize - 1) as usize
    }
    #[inline]
    pub fn cell_items(&self, i: usize, j: usize) -> &[u32] {
        let c = j * self.w + i;
        &self.items[self.start[c] as usize..self.start[c + 1] as usize]
    }
    /// a grid over points, by counting sort
    pub(crate) fn of_points(xs: &[f32], ys: &[f32], cell: f32) -> Grid {
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for (&x, &y) in xs.iter().zip(ys) {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
        if xs.is_empty() {
            return Grid { cell, w: 1, h: 1, start: vec![0, 0], ..Default::default() };
        }
        let mut g = Grid { x0, y0, cell, w: ((x1 - x0) / cell) as usize + 1, h: ((y1 - y0) / cell) as usize + 1, ..Default::default() };
        g.start = vec![0; g.w * g.h + 1];
        for (&x, &y) in xs.iter().zip(ys) {
            let c = g.row(y) * g.w + g.col(x);
            g.start[c + 1] += 1;
        }
        for c in 0..g.w * g.h {
            g.start[c + 1] += g.start[c];
        }
        let mut fill = g.start[..g.w * g.h].to_vec();
        g.items = vec![0; xs.len()];
        for (k, (&x, &y)) in xs.iter().zip(ys).enumerate() {
            let c = g.row(y) * g.w + g.col(x);
            g.items[fill[c] as usize] = k as u32;
            fill[c] += 1;
        }
        g
    }
}

/// a lane's line as edited: points (u metres along the section from its first end, q metres left of its first-to-last
/// way), u rising; `dd` 0 the lanes along that way, 1 back
pub struct LaneLine {
    pub e: u32,
    pub dd: u8,
    pub lane: u8,
    pub pts: Vec<(f32, f32)>,
}

#[derive(Default)]
pub struct Graph {
    pub nx: Vec<f32>,
    pub ny: Vec<f32>,
    pub ea: Vec<u32>,
    pub eb: Vec<u32>,
    pub ep0: Vec<u32>,
    pub epn: Vec<u16>,
    pub ecls: Vec<u8>,
    pub eflags: Vec<u8>,
    pub elf: Vec<u8>,
    pub elb: Vec<u8>,
    pub ehw: Vec<f32>,
    pub esh: Vec<f32>,
    /// sidewalk width left and right of the first-to-last direction (0 = none)
    pub esw: Vec<[f32; 2]>,
    /// signal approach at the end of each direction, and its stop line's distance along that direction
    pub esig: Vec<[u16; 2]>,
    pub esigs: Vec<[f32; 2]>,
    pub ebuilt: Vec<u8>,
    /// the sides of an edge nobody walks (their walking line over another road's carriageway): bit 0 left of its
    /// first-to-last direction, bit 1 right (traffic.py; 0 in a lane graph made before); and the sides with an open
    /// drain or a ditch beside the carriageway, bit 2 left, bit 3 right
    pub enowalk: Vec<u8>,
    /// the room beside each side of an edge (pipeline walkroom.py -> walkroom.bin, set_room): from the carriageway's
    /// edge to the nearest roof, compound wall or gate along its middle, left then right of its first-to-last
    /// direction, in ROOM_UNIT metres (255: none within reach). Empty until the host gives it: everything open
    pub eroom: Vec<[u8; 2]>,
    pub elen: Vec<f32>,
    /// marked crossings on an edge: first index into `cross_s` (sorted by edge) and how many
    pub ecross: Vec<u32>,
    pub ecrossn: Vec<u8>,
    pub cross_s: Vec<f32>,
    /// trotro stops on an edge (the stop and shelter spots, put on the road they stand beside): first index and count
    /// into the lists below, which hold the distance along the edge, the side (1 left, -1 right) and the spot
    pub estop: Vec<u32>,
    pub estopn: Vec<u8>,
    pub stop_u: Vec<f32>,
    pub stop_side: Vec<i8>,
    pub stop_spot: Vec<u32>,
    pub px: Vec<f32>,
    pub py: Vec<f32>,
    /// height of a deck's surface at its points (from the file); NaN where the road lies on the ground
    pub pz: Vec<f32>,
    /// Height profiles: for a road in use, the surface's height every PSTEP metres along it at its left and its right
    /// edge (sidewalks included) and on its centre line, three a station, taken by the host from the ground as the
    /// terrain draws it (the roads lie on it: src/gen/terrainSampler.ts MeshGround), so wheels and feet meet it on
    /// rises between far-apart corner points and on cross slopes (an edge's sample over a step replaced: CROSS_MAX).
    /// `eprof`: where an edge's profile starts in `prof` (NONE = not asked for, PENDING = asked). Asked for as roads
    /// come into range; a fixed arena, started again when full.
    pub eprof: Vec<u32>,
    /// Level crossings (src/rail/crossings.ts, given by the host: Sim::set_fine): each one's box, west, south, east,
    /// north. A road through one takes its profile every PSTEP_FINE metres and keeps its edges' samples (no CROSS_MAX:
    /// the table's skew lifts one edge before the other), so wheels and feet ride the table and its ramps. `efine`: a
    /// byte a section, 1 where it passes through a box (made again when the street paths' edits change the sections)
    pub fine: Vec<[f32; 4]>,
    pub efine: Vec<u8>,
    /// each crossing's strip of track, where the raised sidewalks stop (src/gen/roads.ts crossingAreas): its middle,
    /// the track's direction, its half length along the track and half width across it. Someone on one stands on the
    /// crossing's panel, not a sidewalk's height over it (`kerb_keep`)
    pub strips: Vec<[f32; 6]>,
    /// The level crossings on each section (made with `efine`: mark_fine): the first into the lists below (NONE: none)
    /// and how many. Each: where its centre line meets the track's middle (m from its first point), how far that moves
    /// for each metre to its left (a walker's line on a skewed road), from there along it to the cars' stop line (5 to
    /// 10 m short of the nearest rail: L.I. 2180 reg 175, stop 5 to 15 m from it) and to where walkers wait (2 m past
    /// the strip's edge), and which crossing
    pub erail: Vec<u32>,
    pub erailn: Vec<u8>,
    pub rail_s: Vec<f32>,
    pub rail_k: Vec<f32>,
    pub rail_w: Vec<f32>,
    pub rail_h: Vec<f32>,
    pub rail_x: Vec<u16>,
    /// per crossing: 1 while its road is shut for a train, 2 once the train is within 15 s of it or on it (the host,
    /// from the trains' clock: src/rail/timetable.ts shutAt and NEAR, Sim::rail_shut). The street stops for it on every
    /// preset; at 1 the bold okadas slip past the flag
    pub rail_shut: Vec<u8>,
    /// Squeezes. Two one-way roads running opposite ways can lie closer together than their widths: where a dual
    /// carriageway begins or ends at one point, or its median is narrow. Each one's lanes, laid out about its own
    /// middle, would then run through the other's (the nearest lanes head on). `sq` holds, every SQ metres along such a
    /// road, how far the left edge of its lanes is pressed over to the right; `esq` where a road's samples start
    /// (NONE = not worked out yet, NO_SQ = none). Worked out the first time a road is used; a fixed arena.
    pub esq: Vec<u32>,
    pub sq: Vec<f32>,
    pub prof: Vec<f32>,
    pub prof_used: usize,
    /// each edge's box, its reach included (west, south, east, north), for refresh_box; made when first asked
    pub ebb: Vec<[f32; 4]>,
    pub need: Vec<u32>,
    /// the roads in use whose ground changed under them (refresh_box), each once (`erenew`, a bit a section): their
    /// profiles taken again after those asked for in `need` (which have none), the old ones kept until then
    pub renew: Vec<u32>,
    pub erenew: Vec<u64>,
    pub qx: Vec<f32>,
    pub qy: Vec<f32>,
    pub qz: Vec<f32>,
    pub qh: Vec<u8>,
    qbatch: Vec<(u32, u32)>,
    /// 1 = the host takes this point's height from the ground as it was beside a cutting (a ring over it)
    pub ph: Vec<u8>,
    pub pcum: Vec<f32>,
    /// per node: directed edges leaving it, by the angle they leave at
    pub noff: Vec<u32>,
    pub nadj: Vec<u32>,
    pub nang: Vec<f32>,
    /// how far back from a node a vehicle waits (the widest road meeting there)
    pub nrad: Vec<f32>,
    /// per directed edge, about the node it ends at: bit 0 = roads meet there (3 or more), bit 1 = it gives way
    pub de_ctl: Vec<u8>,
    /// per node: a merge (two one-way roads coming in side by side, one going on, no light): the road that gives way
    /// there holds only the lane of the road beyond it is bound for (veh.rs)
    pub nmerge: Vec<bool>,
    /// per node: the signalised junction whose box it is inside (traffic.py junction_section: the outline of its
    /// approaches' stop lines), NONE outside one (and everywhere in a lane graph made before 15 Nov 2026)
    pub nbox: Vec<u32>,
    /// per edge: 1 inside a signalised junction's box from one of its nodes to another (traffic let in by a light goes
    /// on through it), 2 a short link across a dual carriageway's median where a road crosses it without signals, else 0
    pub ekind: Vec<u8>,
    /// signal approaches: cycle, when the green begins in it, the green's length
    pub appr: Vec<f32>,
    /// approaches from traffic.bin (those after them were set while the game runs: placed.rs)
    pub appr_city: usize,
    /// the city's stop lines turned off while the game runs (placed.rs signal_off): directed edge, approach, stop line
    pub sig_off: Vec<(u32, u16, f32)>,
    pub amber: f32,
    pub all_red: f32,
    pub sx: Vec<f32>,
    pub sy: Vec<f32>,
    pub sz: Vec<f32>,
    pub shd: Vec<f32>,
    pub skind: Vec<u8>,
    pub bx: Vec<f32>,
    pub by: Vec<f32>,
    pub bz: Vec<f32>,
    pub bkind: Vec<u8>,
    /// verge parking spots: place, height (host), the way the car faces
    pub kx: Vec<f32>,
    pub ky: Vec<f32>,
    pub kz: Vec<f32>,
    pub khd: Vec<f32>,
    /// how full a car park of its own is kept (of 255; 0: a street's verge, filled by how busy the street is), and which
    /// places are such a car park's
    pub kown: Vec<u8>,
    pub klots: Vec<u32>,
    /// where people are on foot away from the roads: points (a kind each) and, per point, the points it is linked to
    pub wx: Vec<f32>,
    pub wy: Vec<f32>,
    pub wz: Vec<f32>,
    pub wkind: Vec<u8>,
    pub woff: Vec<u32>,
    pub wadj: Vec<u32>,
    /// How busy each part of the city is (the pipeline's activity map, 200 m cells, rows from the south): a
    /// multiplier in sixteenths for people on foot and one for vehicles. Empty = the same everywhere
    pub act_w: usize,
    pub act_h: usize,
    pub act_x0: f32,
    pub act_y0: f32,
    pub act_cell: f32,
    pub act_ped: Vec<u8>,
    pub act_veh: Vec<u8>,
    pub kgrid: Grid,
    pub wgrid: Grid,
    pub grid: Grid,
    pub sgrid: Grid,
    pub bgrid: Grid,
    /// the street paths edited in the editor laid over the city's (edits.rs)
    pub ed: crate::edits::EditState,
    // What the street paths' edits set beyond the sections themselves (edits.rs; all empty without edits, and nothing
    // a step looks further than that). Kobina, 9 Dec 2026: the lane a vehicle follows, how one road joins the next,
    // where people walk and cross, each seen and corrected in the editor.
    /// per section, its first lane line as edited in `lane_lines` (NONE: none); empty: no lane is edited
    pub lane_ed: Vec<u32>,
    /// lanes whose line is edited, by section
    pub lane_lines: Vec<LaneLine>,
    /// the turns vehicles may not take: (arriving directed edge << 32) | leaving one, sorted
    pub ban: Vec<u64>,
    /// a side's walking band as edited: (section, [left, right] [nearest, farthest] metres from the centre line, NaN:
    /// as walk_off finds it), sorted
    pub walk_band: Vec<(u32, [[f32; 2]; 2])>,
    /// where people may not cross a section: (section, bits: 1 at its first end, 2 at its last, 4 anywhere along it),
    /// sorted
    pub nocross: Vec<(u32, u8)>,
    /// the stretches of a side nobody walks: bridges with no footway where the lane data has one (nofoot.rs)
    pub nofoot: crate::nofoot::NoFoot,
}

fn u32le(d: &[u8], o: usize) -> u32 {
    u32::from_le_bytes([d[o], d[o + 1], d[o + 2], d[o + 3]])
}
fn i32le(d: &[u8], o: usize) -> i32 {
    u32le(d, o) as i32
}
fn u16le(d: &[u8], o: usize) -> u16 {
    u16::from_le_bytes([d[o], d[o + 1]])
}
fn f32le(d: &[u8], o: usize) -> f32 {
    f32::from_bits(u32le(d, o))
}

/// priority of a road where roads meet without signals: lower goes first
#[inline]
pub fn tier(cls: u8, flags: u8) -> u8 {
    if flags & F_ROUNDABOUT != 0 {
        return 0;
    }
    match cls {
        0 | 1 => 1,
        2 => 2,
        3 | 5 | 6 | 7 | 8 => 3,
        4 | 9 => 4,
        10..=12 => 5,
        _ => 6,
    }
}

impl Graph {
    /// traffic.bin after gunzip. Heights of the points on the ground are NaN until the host has written them.
    pub fn parse(d: &[u8]) -> Option<Graph> {
        if d.len() < 60 || &d[0..4] != b"ATRF" {
            return None;
        }
        // version 1: eight counts; version 2: three more (parking, wander points, wander links)
        let version = u32le(d, 4);
        let counts = match version { 1 => 8, 2 | 3 => 11, _ => return None };
        let c = |k: usize| if k < counts { u32le(d, 8 + 4 * k) as usize } else { 0 };
        let (nn, ne, np, ndeck, na, nc, ns, nb) = (c(0), c(1), c(2), c(3), c(4), c(5), c(6), c(7));
        let (nk, nw, nl) = (c(8), c(9), c(10));
        let mut o = 8 + 4 * counts;
        let mut g = Graph { amber: f32le(d, o), all_red: f32le(d, o + 4), ..Default::default() };
        o += 8;
        g.nx.reserve(nn);
        g.ny.reserve(nn);
        for _ in 0..nn {
            g.nx.push(f32le(d, o));
            g.ny.push(f32le(d, o + 4));
            o += 8;
        }
        for _ in 0..ne {
            g.ea.push(u32le(d, o));
            g.eb.push(u32le(d, o + 4));
            g.ep0.push(u32le(d, o + 8));
            g.epn.push(u16le(d, o + 12));
            g.ecls.push(d[o + 14]);
            g.eflags.push(d[o + 15]);
            g.elf.push(d[o + 16]);
            g.elb.push(d[o + 17]);
            g.ehw.push(d[o + 18] as f32 * 0.1);
            g.esh.push(d[o + 19] as f32 * 0.1);
            g.esw.push([d[o + 20] as f32 * 0.1, d[o + 21] as f32 * 0.1]);
            g.esig.push([u16le(d, o + 22), u16le(d, o + 24)]);
            g.esigs.push([u16le(d, o + 26) as f32 * 0.1, u16le(d, o + 28) as f32 * 0.1]);
            g.ebuilt.push(d[o + 30]);
            g.enowalk.push(d[o + 31]);
            o += 32;
        }
        let first = o;
        let mut delta = first + ne * 8;
        g.px = vec![0.0; np];
        g.py = vec![0.0; np];
        g.pz = vec![f32::NAN; np];
        g.ph = vec![0; np];
        for e in 0..ne {
            let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
            let (mut x, mut y) = (i32le(d, first + e * 8), i32le(d, first + e * 8 + 4));
            let high = (g.eflags[e] & F_HIGH != 0) as u8;
            for k in 0..pn {
                if k > 0 {
                    x += u16le(d, delta) as i16 as i32;
                    y += u16le(d, delta + 2) as i16 as i32;
                    delta += 4;
                }
                g.px[p0 + k] = x as f32 * 0.1;
                g.py[p0 + k] = y as f32 * 0.1;
                g.ph[p0 + k] = high;
            }
        }
        o = delta;
        let mut zcount = 0;
        for e in 0..ne {
            if g.eflags[e] & F_DECK == 0 {
                continue;
            }
            let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
            for k in 0..pn {
                let v = u16le(d, o) as i16;
                o += 2;
                zcount += 1;
                if v != i16::MIN {
                    g.pz[p0 + k] = v as f32 * 0.01;
                }
            }
        }
        let _ = ndeck;
        o += (zcount & 1) * 2;
        for _ in 0..na * 3 {
            g.appr.push(f32le(d, o));
            o += 4;
        }
        g.appr_city = na;
        // crossings, by edge
        let mut cr: Vec<(u32, f32)> = (0..nc).map(|k| (u32le(d, o + k * 8), f32le(d, o + k * 8 + 4))).collect();
        o += nc * 8;
        cr.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.partial_cmp(&b.1).unwrap_or(core::cmp::Ordering::Equal)));
        g.ecross = vec![NONE; ne];
        g.ecrossn = vec![0; ne];
        for (k, &(e, s)) in cr.iter().enumerate() {
            let e = e as usize;
            if e < ne {
                if g.ecross[e] == NONE {
                    g.ecross[e] = k as u32;
                }
                g.ecrossn[e] = g.ecrossn[e].saturating_add(1);
            }
            g.cross_s.push(s);
        }
        for _ in 0..ns {
            g.sx.push(i32le(d, o) as f32 * 0.1);
            g.sy.push(i32le(d, o + 4) as f32 * 0.1);
            g.shd.push(d[o + 8] as f32 * (core::f32::consts::TAU / 256.0));
            g.skind.push(d[o + 9]);
            o += 12;
        }
        g.sz = vec![f32::NAN; ns];
        for _ in 0..nb {
            g.bx.push(i32le(d, o) as f32 * 0.1);
            g.by.push(i32le(d, o + 4) as f32 * 0.1);
            g.bkind.push(d[o + 8]);
            o += 12;
        }
        g.bz = vec![f32::NAN; nb];
        for _ in 0..nk {
            g.kx.push(i32le(d, o) as f32 * 0.1);
            g.ky.push(i32le(d, o + 4) as f32 * 0.1);
            g.khd.push(d[o + 8] as f32 * (core::f32::consts::TAU / 256.0));
            g.kown.push(d[o + 10]);
            if d[o + 10] > 0 {
                g.klots.push(g.kown.len() as u32 - 1);
            }
            o += 12;
        }
        g.kz = vec![f32::NAN; nk];
        for _ in 0..nw {
            g.wx.push(i32le(d, o) as f32 * 0.1);
            g.wy.push(i32le(d, o + 4) as f32 * 0.1);
            g.wkind.push(d[o + 8]);
            o += 12;
        }
        g.wz = vec![f32::NAN; nw];
        // links, both ways, as lists per point
        g.woff = vec![0; nw + 1];
        if o + nl * 8 > d.len() {
            return None;
        }
        for k in 0..nl {
            let (a, b) = (u32le(d, o + k * 8) as usize, u32le(d, o + k * 8 + 4) as usize);
            if a < nw && b < nw {
                g.woff[a + 1] += 1;
                g.woff[b + 1] += 1;
            }
        }
        for k in 0..nw {
            g.woff[k + 1] += g.woff[k];
        }
        g.wadj = vec![0; g.woff[nw] as usize];
        let mut fill = g.woff[..nw].to_vec();
        for k in 0..nl {
            let (a, b) = (u32le(d, o + k * 8) as usize, u32le(d, o + k * 8 + 4) as usize);
            if a < nw && b < nw {
                g.wadj[fill[a] as usize] = b as u32;
                fill[a] += 1;
                g.wadj[fill[b] as usize] = a as u32;
                fill[b] += 1;
            }
        }
        o += nl * 8;
        if o > d.len() {
            return None;
        }
        // version 3: the activity map
        // (a 16-byte header: cells across and up, the south-west corner, the cell's size; then the two maps)
        if version >= 3 && o + 16 <= d.len() {
            let (gw, gh) = (u16le(d, o) as usize, u16le(d, o + 2) as usize);
            if o + 16 + 2 * gw * gh <= d.len() && gw > 0 && gh > 0 {
                g.act_w = gw;
                g.act_h = gh;
                g.act_x0 = f32le(d, o + 4);
                g.act_y0 = f32le(d, o + 8);
                g.act_cell = f32le(d, o + 12).max(1.0);
                g.act_ped = d[o + 16..o + 16 + gw * gh].to_vec();
                g.act_veh = d[o + 16 + gw * gh..o + 16 + 2 * gw * gh].to_vec();
                o += 16 + 2 * gw * gh;
            }
        }
        // after it, if there: a junction of several nodes (traffic.py junction_section)
        g.nbox = vec![NONE; g.nx.len()];
        g.ekind = vec![0; g.ea.len()];
        if o + 8 <= d.len() && &d[o..o + 4] == b"JNCT" {
            let n = u32le(d, o + 4) as usize;
            o += 8;
            if o + n * 8 + 4 <= d.len() {
                for k in 0..n {
                    let (node, site) = (u32le(d, o + k * 8) as usize, u32le(d, o + k * 8 + 4));
                    if node < g.nbox.len() {
                        g.nbox[node] = site;
                    }
                }
                o += n * 8;
                let m = u32le(d, o) as usize;
                o += 4;
                if o + m * 8 <= d.len() {
                    for k in 0..m {
                        let (e, kind) = (u32le(d, o + k * 8) as usize, u32le(d, o + k * 8 + 4));
                        if e < g.ekind.len() {
                            g.ekind[e] = kind.min(255) as u8;
                        }
                    }
                }
            }
        }
        g.eprof = vec![NONE; ne];
        g.esq = vec![NONE; ne];
        g.sq = Vec::with_capacity(SQ_FLOATS);
        g.prof = vec![0.0; PROF_FLOATS];
        g.need = Vec::with_capacity(1024);
        g.renew = Vec::with_capacity(1024);
        g.erenew = vec![0; ne.div_ceil(64)];
        g.qx = Vec::with_capacity(16384);
        g.qy = Vec::with_capacity(16384);
        g.qz = Vec::with_capacity(16384);
        g.qh = Vec::with_capacity(16384);
        g.qbatch = Vec::with_capacity(1024);
        g.build();
        Some(g)
    }

    pub(crate) fn build(&mut self) {
        let tm = crate::edits::Tm::new();
        let (ne, nn) = (self.ea.len(), self.nx.len());
        // lengths
        self.pcum = vec![0.0; self.px.len()];
        self.elen = vec![0.0; ne];
        for e in 0..ne {
            self.edge_len(e);
        }
        tm.at("b.lengths");
        // adjacency, by angle
        self.noff = vec![0; nn + 1];
        for e in 0..ne {
            self.noff[self.ea[e] as usize + 1] += 1;
            self.noff[self.eb[e] as usize + 1] += 1;
        }
        for n in 0..nn {
            self.noff[n + 1] += self.noff[n];
        }
        let mut fill = self.noff[..nn].to_vec();
        self.nadj = vec![0; ne * 2];
        self.nang = vec![0.0; ne * 2];
        for e in 0..ne {
            for d in 0..2u32 {
                let n = if d == 0 { self.ea[e] } else { self.eb[e] } as usize;
                let a = self.at_de(e as u32 * 2 + d, 0.0);
                let k = fill[n] as usize;
                fill[n] += 1;
                self.nadj[k] = e as u32 * 2 + d;
                self.nang[k] = a.ty.atan2(a.tx);
            }
        }
        tm.at("b.adjacency");
        self.nrad = vec![3.0; nn];
        self.de_ctl = vec![0; ne * 2];
        self.nmerge = vec![false; nn];
        for n in 0..nn {
            self.node_build(n);
        }
        tm.at("b.nodes");
        self.edge_grid();
        tm.at("b.grid");
        self.sgrid = Grid::of_points(&self.sx, &self.sy, SCELL);
        self.bgrid = Grid::of_points(&self.bx, &self.by, CELL);
        tm.at("b.sgrid+bgrid");
        self.stops_build();
        tm.at("b.stops");
        self.kgrid = Grid::of_points(&self.kx, &self.ky, CELL);
        self.wgrid = Grid::of_points(&self.wx, &self.wy, SCELL);
        tm.at("b.kgrid+wgrid");
        if self.ed.city.is_none() {
            self.ed.built_sig = self.esig.clone();
        }
    }

    /// a section's length and its points' distances along it
    pub(crate) fn edge_len(&mut self, e: usize) {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        let mut s = 0.0f32;
        for k in 1..pn {
            let (dx, dy) = (self.px[p0 + k] - self.px[p0 + k - 1], self.py[p0 + k] - self.py[p0 + k - 1]);
            s += (dx * dx + dy * dy).sqrt();
            self.pcum[p0 + k] = s;
        }
        self.elen[e] = s.max(0.01);
    }

    /// a node's roads put in order by angle, its radius, who gives way there, whether it is a merge (its slice of
    /// `nadj` / `nang` filled; `de_ctl` of the roads arriving and `nmerge` as they were left: 0 and false)
    pub(crate) fn node_build(&mut self, n: usize) {
        let (a, b) = (self.noff[n] as usize, self.noff[n + 1] as usize);
        // insertion sort by angle (a node has a handful of roads)
        for i in a + 1..b {
            let mut j = i;
            while j > a && self.nang[j - 1] > self.nang[j] {
                self.nang.swap(j - 1, j);
                self.nadj.swap(j - 1, j);
                j -= 1;
            }
        }
        let mut best = u8::MAX;
        let mut rad = 2.5f32;
        for k in a..b {
            let e = (self.nadj[k] >> 1) as usize;
            best = best.min(tier(self.ecls[e], self.eflags[e]));
            rad = rad.max(self.ehw[e] + 1.5);
        }
        self.nrad[n] = rad.min(14.0);
        if b - a >= 3 {
            // One line through the junction has the right of way: of the roads of the highest standing there, the
            // two that run most nearly straight into each other (the wider pair where two such lines cross). All
            // the others give way, also those of the same standing: where two main roads cross without signals
            // neither used to give way, and their traffic drove through each other. Where no two of them make a
            // line (a fork of three equals) everyone gives way and takes turns.
            // (a roundabout's own ring is its line: tier() puts it first)
            let mut line = (usize::MAX, usize::MAX);
            let mut score = f32::MAX;
            for i in a..b {
                let ei = (self.nadj[i] >> 1) as usize;
                if tier(self.ecls[ei], self.eflags[ei]) != best {
                    continue;
                }
                for j in i + 1..b {
                    let ej = (self.nadj[j] >> 1) as usize;
                    if ej == ei || tier(self.ecls[ej], self.eflags[ej]) != best {
                        continue;
                    }
                    let mut d = (self.nang[j] - self.nang[i]).abs();
                    if d > core::f32::consts::PI {
                        d = core::f32::consts::TAU - d;
                    }
                    let off = core::f32::consts::PI - d; // how far from straight on
                    // traffic must be able to run along it: in by one, out by the other
                    let (oi, oj) = (self.nadj[i], self.nadj[j]);
                    let runs = (self.lanes(oi ^ 1) > 0 && self.lanes(oj) > 0) || (self.lanes(oj ^ 1) > 0 && self.lanes(oi) > 0);
                    let sc = off - 0.04 * (self.ehw[ei] + self.ehw[ej]);
                    if off < 0.7 && runs && sc < score {
                        score = sc;
                        line = (i, j);
                    }
                }
            }
            for k in a..b {
                let de = self.nadj[k] ^ 1; // the same road, arriving
                self.de_ctl[de as usize] = 1 | if k == line.0 || k == line.1 { 0 } else { 2 };
            }
        }
        // A node inside a signalised junction's box (a junction of several nodes: a dual carriageway's, or one whose
        // stop line is out on its road): a road that comes into it from outside with no light of its own gives way
        // to the traffic the lights let through (Kobina, 14 Nov 2026: "many a time I see that the NPC seem
        // confused"); within the box the node's own line keeps its right of way (made all the box's roads' instead,
        // a slip road and its main road met at a merge with neither giving way: 75 -> 94 vehicles driven into
        // another in trafficcheck's city run).
        if b - a >= 3 && self.nbox[n] != NONE {
            for k in a..b {
                let de = self.nadj[k] ^ 1;
                let e = (de >> 1) as usize;
                if self.esig[e][(de & 1) as usize] == NO_SIG && self.ekind[e] != 1 {
                    self.de_ctl[de as usize] = 1 | 2;
                }
            }
        } else if b - a == 3 {
            // A merge: two one-way roads coming in side by side (within 35 degrees of each other) and one going on,
            // with no light (a slip road onto its main road). The slip road still gives way, but when one of its
            // vehicles takes the node only the main road's vehicles bound for the same lane of the road beyond
            // stand for it (veh.rs): holding the whole node, all the main road's lanes stood for each one, and the
            // N6 north of the Alajo bridge moved at 0.5 m/s, its slip road at 0.2 (15 Nov 2026, Kobina: "fix the
            // broken lanes from overpass to abeka junction"). (Neither giving way there instead, more were driven
            // into another in trafficcheck's city runs: 82 -> 88, 38 -> 50, 64 -> 76 over three seeds)
            let (mut ins, mut n_in, mut n_out) = ([0usize; 2], 0usize, 0usize);
            for k in a..b {
                let o = self.nadj[k];
                let (lo, li) = (self.lanes(o), self.lanes(o ^ 1));
                if lo > 0 && li == 0 {
                    n_out += 1;
                } else if li > 0 && lo == 0 {
                    if n_in < 2 {
                        ins[n_in] = k;
                    }
                    n_in += 1;
                }
            }
            let lit = |k: usize| {
                let de = self.nadj[k] ^ 1;
                self.esig[(de >> 1) as usize][(de & 1) as usize] != NO_SIG
            };
            if n_in == 2 && n_out == 1 && !lit(ins[0]) && !lit(ins[1]) {
                let mut d = (self.nang[ins[0]] - self.nang[ins[1]]).abs();
                if d > core::f32::consts::PI {
                    d = core::f32::consts::TAU - d;
                }
                if d < 0.61 {
                    self.nmerge[n] = true;
                }
            }
        }
    }

    /// `base` (a grid of the city's sections) with the sections in `dirty` where they now run: each taken out of the
    /// cells it was in and put into those its box now touches (the street paths' edits: a section reshaped, split or
    /// added). One pass over the base's cells and items, no section's points but the dirty ones' read
    pub(crate) fn grid_over(&self, base: &Grid, dirty: &[u32], is_dirty: &[bool]) -> Grid {
        let mut add: Vec<(u32, u32)> = Vec::new();
        for &e in dirty {
            let e = e as usize;
            if e >= self.ea.len() {
                continue;
            }
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            let (mut ax, mut ay, mut bx, mut by) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
            for k in p0..p0 + pn {
                ax = ax.min(self.px[k]);
                ay = ay.min(self.py[k]);
                bx = bx.max(self.px[k]);
                by = by.max(self.py[k]);
            }
            for j in base.row(ay)..=base.row(by) {
                for i in base.col(ax)..=base.col(bx) {
                    add.push(((j * base.w + i) as u32, e as u32));
                }
            }
        }
        add.sort_unstable();
        add.dedup();
        let cells = base.w * base.h;
        let mut g = Grid { x0: base.x0, y0: base.y0, cell: base.cell, w: base.w, h: base.h, ..Default::default() };
        g.start = Vec::with_capacity(cells + 1);
        g.items = Vec::with_capacity(base.items.len() + add.len());
        let mut ai = 0usize;
        for c in 0..cells {
            g.start.push(g.items.len() as u32);
            for &e in &base.items[base.start[c] as usize..base.start[c + 1] as usize] {
                if !is_dirty.get(e as usize).copied().unwrap_or(false) {
                    g.items.push(e);
                }
            }
            while ai < add.len() && add[ai].0 as usize == c {
                g.items.push(add[ai].1);
                ai += 1;
            }
        }
        g.start.push(g.items.len() as u32);
        g
    }

    /// the stops, each on the nearest road within 14 m
    pub(crate) fn stops_build(&mut self) {
    // the stops, each on the nearest road within 14 m
    let ne = self.ea.len();
        let mut stops: Vec<(u32, f32, i8, u32)> = Vec::new();
    for s in 0..self.sx.len() {
        if self.skind[s] >= 2 {
            if let Some((e, u, q)) = self.nearest_edge(self.sx[s], self.sy[s], 14.0) {
                if self.ecls[e] <= 12 {
                    stops.push((e as u32, u, if q > 0.0 { 1 } else { -1 }, s as u32));
                }
            }
        }
    }
    stops.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.partial_cmp(&b.1).unwrap_or(core::cmp::Ordering::Equal)));
    // (made again when the street paths' edits are laid: edits.rs)
    self.stop_u.clear();
    self.stop_side.clear();
    self.stop_spot.clear();
    self.estop = vec![NONE; ne];
    self.estopn = vec![0; ne];
    for (k, &(e, u, side, spot)) in stops.iter().enumerate() {
        let e = e as usize;
        if self.estop[e] == NONE {
            self.estop[e] = k as u32;
        }
        self.estopn[e] = self.estopn[e].saturating_add(1);
        self.stop_u.push(u);
        self.stop_side.push(side);
        self.stop_spot.push(spot);
    }
    }

    /// the sections into the grid cells their boxes touch
    pub(crate) fn edge_grid(&mut self) {
        let ne = self.ea.len();
        // edges into the grid cells their boxes touch
        let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for (&x, &y) in self.px.iter().zip(&self.py) {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
        let mut g = Grid { x0, y0, cell: CELL, w: ((x1 - x0) / CELL) as usize + 1, h: ((y1 - y0) / CELL) as usize + 1, ..Default::default() };
        g.start = vec![0; g.w * g.h + 1];
        let mut boxes = Vec::with_capacity(ne);
        for e in 0..ne {
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            let (mut ax, mut ay, mut bx, mut by) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
            for k in p0..p0 + pn {
                ax = ax.min(self.px[k]);
                ay = ay.min(self.py[k]);
                bx = bx.max(self.px[k]);
                by = by.max(self.py[k]);
            }
            let bb = (g.col(ax), g.row(ay), g.col(bx), g.row(by));
            for j in bb.1..=bb.3 {
                for i in bb.0..=bb.2 {
                    g.start[j * g.w + i + 1] += 1;
                }
            }
            boxes.push(bb);
        }
        for c in 0..g.w * g.h {
            g.start[c + 1] += g.start[c];
        }
        let mut fill = g.start[..g.w * g.h].to_vec();
        g.items = vec![0; *g.start.last().unwrap() as usize];
        for (e, bb) in boxes.iter().enumerate() {
            for j in bb.1..=bb.3 {
                for i in bb.0..=bb.2 {
                    let c = j * g.w + i;
                    g.items[fill[c] as usize] = e as u32;
                    fill[c] += 1;
                }
            }
        }
        self.grid = g;
    }

    /// How busy it is at a point: the multipliers for people on foot and for vehicles (1 = the city's ordinary level),
    /// blended between the map's cells. O(1).
    #[inline]
    pub fn activity(&self, x: f32, y: f32) -> (f32, f32) {
        if self.act_ped.is_empty() {
            return (1.0, 1.0);
        }
        let fx = ((x - self.act_x0) / self.act_cell - 0.5).clamp(0.0, self.act_w as f32 - 1.001);
        let fy = ((y - self.act_y0) / self.act_cell - 0.5).clamp(0.0, self.act_h as f32 - 1.001);
        let (i, j) = (fx as usize, fy as usize);
        let (tx, ty) = (fx - i as f32, fy - j as f32);
        let k = j * self.act_w + i;
        let (i1, j1) = (if i + 1 < self.act_w { 1 } else { 0 }, if j + 1 < self.act_h { self.act_w } else { 0 });
        let mix = |m: &[u8]| {
            let (a, b, c, e) = (m[k] as f32, m[k + i1] as f32, m[k + j1] as f32, m[k + j1 + i1] as f32);
            ((a + (b - a) * tx) * (1.0 - ty) + (c + (e - c) * tx) * ty) * (1.0 / 16.0)
        };
        (mix(&self.act_ped), mix(&self.act_veh))
    }

    /// How far over the ground someone standing at a point is: a raised sidewalk's top (SIDEWALK_UP) where the point
    /// lies on the sidewalk of the road nearest it (from its kerb's face to its outer edge, a hand's breadth either
    /// way), else 0. Every sidewalk is drawn raised, kerbed or not (src/gen/roads.ts). Not for every step: it walks
    /// the edges round the point, as nearest_edge does (a stander's spawn).
    pub fn walk_raise(&self, x: f32, y: f32) -> f32 {
        let Some((e, _, q)) = self.nearest_edge(x, y, 14.0) else { return 0.0 };
        let left = q > 0.0;
        let (hw, sw) = (self.ehw[e], self.esw[e][if left { 0 } else { 1 }]);
        if sw <= 0.3 {
            return 0.0;
        }
        let kerb = if self.eflags[e] & if left { F_KERB_L } else { F_KERB_R } != 0 { 0.2 } else { 0.0 };
        let a = q.abs() - hw;
        if a > 0.05 && a < kerb + sw + 0.1 { SIDEWALK_UP } else { 0.0 }
    }

    /// the road nearest a point within `reach` metres: the edge, the distance along it, and how far left of its centre
    /// line the point lies (load-time: it walks the edges of the grid cells round the point)
    pub fn nearest_edge(&self, x: f32, y: f32, reach: f32) -> Option<(usize, f32, f32)> {
        let g = &self.grid;
        let mut best: Option<(usize, f32, f32)> = None;
        let mut bd = reach * reach;
        for j in g.row(y - reach)..=g.row(y + reach) {
            for i in g.col(x - reach)..=g.col(x + reach) {
                for &e in g.cell_items(i, j) {
                    let e = e as usize;
                    let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
                    for k in 0..pn - 1 {
                        let (ax, ay, bx, by) = (self.px[p0 + k], self.py[p0 + k], self.px[p0 + k + 1], self.py[p0 + k + 1]);
                        let (dx, dy) = (bx - ax, by - ay);
                        let l2 = (dx * dx + dy * dy).max(1e-6);
                        let t = (((x - ax) * dx + (y - ay) * dy) / l2).clamp(0.0, 1.0);
                        let (qx, qy) = (x - ax - dx * t, y - ay - dy * t);
                        let d2 = qx * qx + qy * qy;
                        if d2 < bd {
                            bd = d2;
                            let l = l2.sqrt();
                            best = Some((e, self.pcum[p0 + k] + t * l, (-dy * qx + dx * qy) / l));
                        }
                    }
                }
            }
        }
        best
    }

    #[inline]
    pub fn n_edges(&self) -> usize {
        self.ea.len()
    }
    #[inline]
    pub fn end_node(&self, de: u32) -> u32 {
        if de & 1 == 0 { self.eb[(de >> 1) as usize] } else { self.ea[(de >> 1) as usize] }
    }
    #[inline]
    pub fn lanes(&self, de: u32) -> u8 {
        if de & 1 == 0 { self.elf[(de >> 1) as usize] } else { self.elb[(de >> 1) as usize] }
    }
    /// The room beside side `k` (0 left of its first-to-last direction, 1 right) of edge `e`: metres from the
    /// carriageway's edge to the nearest roof or wall (walkroom.bin); ROOM_OPEN where nothing stands within reach or
    /// the host has given none
    #[inline]
    pub fn room(&self, e: usize, k: usize) -> f32 {
        match self.eroom.get(e) {
            Some(r) if r[k] < 255 => r[k] as f32 * ROOM_UNIT,
            _ => ROOM_OPEN,
        }
    }

    /// walkroom.bin after gunzip (pipeline walkroom.py): kept when it was made from this lane graph (its count of
    /// edges, and a check over their ends, points and widths, agree)
    pub fn set_room(&mut self, d: &[u8]) -> bool {
        self.eroom.clear();
        self.set_room_in(d)
    }
    fn set_room_in(&mut self, d: &[u8]) -> bool {
        if d.len() < 16 || &d[0..4] != b"AWRM" || u32le(d, 4) != 1 {
            return false;
        }
        let ne = self.ea.len();
        if u32le(d, 8) as usize != ne || d.len() < 16 + ne * 2 {
            return false;
        }
        let mut check = 0u32;
        for e in 0..ne {
            let hw_dm = (self.ehw[e] * 10.0).round() as u32;
            check = check.wrapping_add(self.ea[e].wrapping_mul(31)).wrapping_add(self.eb[e].wrapping_mul(17))
                .wrapping_add((self.epn[e] as u32).wrapping_mul(7)).wrapping_add(hw_dm);
        }
        if check != u32le(d, 12) {
            return false;
        }
        self.eroom = d[16..16 + ne * 2].chunks_exact(2).map(|c| [c[0], c[1]]).collect();
        true
    }

    #[inline]
    pub fn lane_w(&self, e: usize) -> f32 {
        if self.elb[e] == 0 {
            (2.0 * self.ehw[e] - self.esh[e]) / self.elf[e].max(1) as f32
        } else {
            self.ehw[e] / self.elf[e].max(1) as f32
        }
    }
    /// how far right of the centre line a lane's middle runs, for travel along `de` (lane 0 is the innermost)
    #[inline]
    pub fn lane_right(&self, de: u32, lane: u8) -> f32 {
        let e = (de >> 1) as usize;
        let lw = self.lane_w(e);
        if self.elb[e] == 0 { -self.ehw[e] + (lane as f32 + 0.5) * lw } else { (lane as f32 + 0.5) * lw }
    }

    /// Work out a road's squeeze, once (see `esq`): a one-way road's samples of how far it is pressed over by a one-way
    /// road on its left that runs the other way, half the shortfall each.
    pub fn squeeze_make(&mut self, e: usize) {
        if self.esq[e] != NONE {
            return;
        }
        self.esq[e] = NO_SQ;
        if self.elb[e] != 0 || self.elf[e] == 0 {
            return;
        }
        let n = (self.elen[e] / SQ).ceil() as usize + 1;
        if n > SQ_FLOATS / 4 {
            return;
        }
        if self.sq.len() + n > SQ_FLOATS {
            // the arena is full (a long flight over much of the city): start again. Every road is worked out anew
            // as it is next used (a vehicle's own roads at its next step)
            self.sq.clear();
            for k in self.esq.iter_mut() {
                *k = NONE;
            }
            self.esq[e] = NO_SQ;
        }
        let at = self.sq.len();
        let mut any = false;
        for k in 0..n {
            let v = self.squeeze_sample(e, (k as f32 * SQ).min(self.elen[e]));
            any |= v > 0.0;
            self.sq.push(v);
        }
        if any {
            self.esq[e] = at as u32;
        } else {
            self.sq.truncate(at);
        }
    }

    fn squeeze_sample(&self, e: usize, u: f32) -> f32 {
        let a = self.at(e, u);
        let (lx, ly) = (-a.ty, a.tx); // to the left of travel
        let hw = self.ehw[e];
        let za = self.deck_z(e, u);
        let reach = hw + 9.0;
        let g = &self.grid;
        let mut need = 0.0f32;
        for cj in g.row(a.y - reach)..=g.row(a.y + reach) {
            for ci in g.col(a.x - reach)..=g.col(a.x + reach) {
                for &o in g.cell_items(ci, cj) {
                    let o = o as usize;
                    if o == e || self.elb[o] != 0 || self.elf[o] == 0 {
                        continue;
                    }
                    // the nearest point of its middle line, and its way there
                    let (p0, pn) = (self.ep0[o] as usize, self.epn[o] as usize);
                    let (mut best, mut bx, mut by, mut btx, mut bty, mut bu) = (f32::MAX, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
                    for k in p0..p0 + pn - 1 {
                        let (dx, dy) = (self.px[k + 1] - self.px[k], self.py[k + 1] - self.py[k]);
                        let l2 = (dx * dx + dy * dy).max(1e-6);
                        let t = (((a.x - self.px[k]) * dx + (a.y - self.py[k]) * dy) / l2).clamp(0.0, 1.0);
                        let (qx, qy) = (self.px[k] + dx * t, self.py[k] + dy * t);
                        let d2 = (qx - a.x) * (qx - a.x) + (qy - a.y) * (qy - a.y);
                        if d2 < best {
                            let l = l2.sqrt();
                            best = d2;
                            bx = qx;
                            by = qy;
                            btx = dx / l;
                            bty = dy / l;
                            bu = self.pcum[k] + t * l;
                        }
                    }
                    let room = hw + self.ehw[o] + 1.0;
                    if best >= room * room || a.tx * btx + a.ty * bty > -0.7 {
                        continue;
                    }
                    let d = best.sqrt();
                    if d > 0.3 && (bx - a.x) * lx + (by - a.y) * ly < 0.0 {
                        continue; // on its right: not what it meets
                    }
                    // (not one above the other: a deck over a road)
                    let zb = self.deck_z(o, bu);
                    if za.is_nan() != zb.is_nan() || (za - zb).abs() > 3.0 {
                        continue;
                    }
                    need = need.max((room - d) * 0.5);
                }
            }
        }
        need.min(hw + 0.5)
    }

    /// how far the left edge of the lanes is pressed over to the right, `s` metres along a direction of a road
    #[inline]
    pub fn squeeze(&self, de: u32, s: f32) -> f32 {
        let e = (de >> 1) as usize;
        let k = self.esq[e];
        if k >= NO_SQ {
            return 0.0;
        }
        let u = if de & 1 == 0 { s } else { self.elen[e] - s };
        let n = (self.elen[e] / SQ).ceil() as usize + 1;
        // (the last sample is at the road's end, which may be less than a whole step on)
        let f = (u / SQ).clamp(0.0, n as f32 - 1.0);
        let i = (f as usize).min(n - 2);
        let last = self.elen[e] - (n - 2) as f32 * SQ;
        let t = if i == n - 2 { ((u - i as f32 * SQ) / last.max(0.1)).clamp(0.0, 1.0) } else { f - i as f32 };
        let k = k as usize + i;
        self.sq[k] + (self.sq[k + 1] - self.sq[k]) * t
    }

    /// the lanes as a squeeze leaves them: what their spacing is times, and where their middle is. Pressed closer
    /// than a vehicle is wide they run together into one file down the middle of the room that is left
    #[inline]
    fn squeezed(&self, e: usize, q: f32) -> (f32, f32) {
        let hw = self.ehw[e];
        let k = 1.0 - q / (2.0 * hw);
        let gap = self.lane_w(e) * k;
        let m = ((TIGHT + 0.5 - gap) / 1.0).clamp(0.0, 1.0);
        (k * (1.0 - m), q * 0.5)
    }

    /// a lane's middle, metres to the right of the road's, `s` along it: `lane_right` with the squeeze there, or its
    /// line as edited
    #[inline]
    pub fn lane_at(&self, de: u32, lane: u8, s: f32) -> f32 {
        if !self.lane_ed.is_empty() {
            if let Some(r) = self.lane_edited(de, lane, s) {
                return r;
            }
        }
        let r = self.lane_right(de, lane);
        let q = self.squeeze(de, s);
        if q <= 0.0 {
            return r;
        }
        let (k, mid) = self.squeezed((de >> 1) as usize, q);
        mid + r * k
    }

    /// `lane_right`, or the lane's line as edited where it is (what is checked against where a vehicle stands)
    #[inline]
    pub fn lane_right_at(&self, de: u32, lane: u8, s: f32) -> f32 {
        if !self.lane_ed.is_empty() {
            if let Some(r) = self.lane_edited(de, lane, s) {
                return r;
            }
        }
        self.lane_right(de, lane)
    }

    /// an edited lane's middle `s` metres along `de`, metres right of the centre line (None: the lane is not edited)
    pub fn lane_edited(&self, de: u32, lane: u8, s: f32) -> Option<f32> {
        let e = (de >> 1) as usize;
        let mut k = *self.lane_ed.get(e)? as usize;
        let dd = (de & 1) as u8;
        while k < self.lane_lines.len() && self.lane_lines[k].e as usize == e {
            let l = &self.lane_lines[k];
            if l.dd == dd && l.lane == lane {
                let u = if dd == 0 { s } else { self.elen[e] - s };
                let p = &l.pts;
                let q = if u <= p[0].0 {
                    p[0].1
                } else if u >= p[p.len() - 1].0 {
                    p[p.len() - 1].1
                } else {
                    let i = p.partition_point(|a| a.0 <= u).max(1) - 1;
                    let t = (u - p[i].0) / (p[i + 1].0 - p[i].0).max(1e-4);
                    p[i].1 + (p[i + 1].1 - p[i].1) * t
                };
                return Some(if dd == 0 { -q } else { q });
            }
            k += 1;
        }
        None
    }

    /// vehicles may not turn from `de` into `o` (edited)
    #[inline]
    pub fn banned(&self, de: u32, o: u32) -> bool {
        !self.ban.is_empty() && self.ban.binary_search(&(((de as u64) << 32) | o as u64)).is_ok()
    }

    /// a side's walking band as edited ([nearest, farthest] metres from the centre line; `k` 0 left, 1 right)
    #[inline]
    pub fn band_edited(&self, e: usize, k: usize) -> Option<[f32; 2]> {
        if self.walk_band.is_empty() {
            return None;
        }
        let i = self.walk_band.binary_search_by_key(&(e as u32), |b| b.0).ok()?;
        let b = self.walk_band[i].1[k];
        if b[0].is_finite() && b[1].is_finite() { Some(b) } else { None }
    }

    /// where people may not cross section `e` (bits: 1 at its first end, 2 at its last, 4 anywhere along it)
    #[inline]
    pub fn nocross_of(&self, e: usize) -> u8 {
        if self.nocross.is_empty() {
            return 0;
        }
        match self.nocross.binary_search_by_key(&(e as u32), |b| b.0) {
            Ok(i) => self.nocross[i].1,
            Err(_) => 0,
        }
    }

    /// lanes' spacing at `s` (middle to middle)
    #[inline]
    pub fn lane_gap(&self, de: u32, s: f32) -> f32 {
        let e = (de >> 1) as usize;
        let q = self.squeeze(de, s);
        if q <= 0.0 { self.lane_w(e) } else { self.lane_w(e) * self.squeezed(e, q).0 }
    }

    /// the centre line `u` metres from the section's first point. Its corners are rounded (Kobina, 22 Oct 2026: the
    /// vehicles followed "the jagged or polygon-like curves of the roads"): within `d` of a corner the line is the
    /// quadratic curve from the point `d` before it to the point `d` after, the corner its control point, so the
    /// direction turns through the corner instead of at it. `d` is half the shorter piece either side (a bend drawn as
    /// many short pieces becomes one smooth curve through their middles), and no more than keeps the curve within
    /// CORNER_OFF of the corner (the drawn road keeps its corners; a sharp one is turned over a few metres)
    pub fn at(&self, e: usize, u: f32) -> At {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        let cum = &self.pcum[p0..p0 + pn];
        let u = u.clamp(0.0, self.elen[e]);
        // binary search for the segment
        let (mut lo, mut hi) = (0usize, pn - 1);
        while hi - lo > 1 {
            let mid = (lo + hi) >> 1;
            if cum[mid] <= u { lo = mid } else { hi = mid }
        }
        let (i, j) = (p0 + lo, p0 + lo + 1);
        let l = (cum[lo + 1] - cum[lo]).max(1e-4);
        let w = u - cum[lo];
        let (dx, dy) = (self.px[j] - self.px[i], self.py[j] - self.py[i]);
        let (ux, uy) = (dx / l, dy / l);
        // the corner this end of the piece is nearer, if it is one (not the section's ends) and within its curve
        if w < l * 0.5 && lo > 0 {
            let lp = cum[lo] - cum[lo - 1];
            if lp > 1e-4 {
                let (ax, ay) = ((self.px[i] - self.px[i - 1]) / lp, (self.py[i] - self.py[i - 1]) / lp);
                let d = corner_d(ax * ux + ay * uy, lp, l);
                if w < d {
                    return corner(self.px[i], self.py[i], ax, ay, ux, uy, d, (w + d) / (2.0 * d));
                }
            }
        } else if w >= l * 0.5 && lo + 2 < pn {
            let ln = cum[lo + 2] - cum[lo + 1];
            if ln > 1e-4 {
                let (bx, by) = ((self.px[j + 1] - self.px[j]) / ln, (self.py[j + 1] - self.py[j]) / ln);
                let d = corner_d(ux * bx + uy * by, l, ln);
                if l - w < d {
                    return corner(self.px[j], self.py[j], ux, uy, bx, by, d, (w - (l - d)) / (2.0 * d));
                }
            }
        }
        let t = w / l;
        At { x: self.px[i] + dx * t, y: self.py[i] + dy * t, z: f32::NAN, tx: ux, ty: uy, slope: 0.0 }
    }

    /// the deck's own height `u` metres along an edge, NaN where it lies on the ground there
    pub(crate) fn deck_z(&self, e: usize, u: f32) -> f32 {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        let cum = &self.pcum[p0..p0 + pn];
        let (mut lo, mut hi) = (0usize, pn - 1);
        while hi - lo > 1 {
            let mid = (lo + hi) >> 1;
            if cum[mid] <= u { lo = mid } else { hi = mid }
        }
        let t = (u - cum[lo]) / (cum[lo + 1] - cum[lo]).max(1e-4);
        let (z0, z1) = (self.pz[p0 + lo], self.pz[p0 + lo + 1]);
        z0 + (z1 - z0) * t.clamp(0.0, 1.0)
    }

    /// how far left and right of the centre line an edge's profile is taken: the carriageway and its sidewalk, or the
    /// verge people walk on where there is none
    #[inline]
    fn reach(&self, e: usize) -> (f32, f32) {
        (self.ehw[e] + self.esw[e][0].max(1.2), self.ehw[e] + self.esw[e][1].max(1.2))
    }

    #[inline]
    fn stations(&self, e: usize) -> usize {
        if self.efine.get(e).copied().unwrap_or(0) != 0 {
            return ((self.elen[e] / PSTEP_FINE).ceil().min(FINE_MAX) as usize + 1).max(2);
        }
        ((self.elen[e] / PSTEP).ceil() as usize + 1).clamp(2, 3000)
    }

    /// the crossings from now on, ten numbers each: the box (west, south, east, north) and the strip of track (middle
    /// east and north, the track's direction, half length along it, half width across), and the sections through
    /// them marked
    pub fn set_fine(&mut self, b: &[f32]) {
        self.fine = b.chunks_exact(10).map(|c| [c[0], c[1], c[2], c[3]]).collect();
        self.strips = b.chunks_exact(10).map(|c| [c[4], c[5], c[6], c[7], c[8], c[9]]).collect();
        self.mark_fine();
    }

    /// 0 where a point on section `e` lies on a crossing's strip of track (the sidewalks stop there: a walker's
    /// sidewalk height is not added), else 1. Only sections through a crossing look (a few strips each)
    #[inline]
    pub fn kerb_keep(&self, e: usize, x: f32, y: f32) -> f32 {
        if self.efine.get(e).copied().unwrap_or(0) == 0 {
            return 1.0;
        }
        for s in &self.strips {
            let (dx, dy) = (x - s[0], y - s[1]);
            if (dx * s[2] + dy * s[3]).abs() <= s[4] && (dy * s[2] - dx * s[3]).abs() <= s[5] {
                return 0.0;
            }
        }
        1.0
    }

    /// which sections pass through a crossing's box (their points' segments, the road's reach round them, tested box
    /// against box: a few too many is harmless, their profiles are only finer). Their profiles are asked for again
    pub fn mark_fine(&mut self) {
        let ne = self.elen.len();
        // (while playing too, when one is put down or changed in the editor: a road no longer through one, or newly, asks for its profile again, whose stations are
        // other ones; what else lies in a changed box is asked for by refresh_box)
        let was = std::mem::replace(&mut self.efine, vec![0; ne]);
        for e in 0..ne {
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            let (wl, wr) = self.reach(e);
            let m = wl.max(wr) + 1.0;
            'pts: for k in p0..(p0 + pn).saturating_sub(1) {
                let (ax, ay, bx, by) = (self.px[k], self.py[k], self.px[k + 1], self.py[k + 1]);
                let (x0, x1, y0, y1) = (ax.min(bx) - m, ax.max(bx) + m, ay.min(by) - m, ay.max(by) + m);
                for f in &self.fine {
                    if x1 >= f[0] && x0 <= f[2] && y1 >= f[1] && y0 <= f[3] {
                        self.efine[e] = 1;
                        break 'pts;
                    }
                }
            }
            if self.efine[e] != was.get(e).copied().unwrap_or(0) && self.eprof[e] < PENDING {
                self.eprof[e] = NONE;
            }
        }
        self.mark_rail();
    }

    /// where each section through a crossing meets its track (its points' segments against each strip's middle line)
    fn mark_rail(&mut self) {
        let ne = self.elen.len();
        self.erail = vec![NONE; ne];
        self.erailn = vec![0; ne];
        self.rail_s.clear();
        self.rail_k.clear();
        self.rail_w.clear();
        self.rail_h.clear();
        self.rail_x.clear();
        for e in 0..ne {
            if self.efine[e] == 0 {
                continue;
            }
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            for k in p0..(p0 + pn).saturating_sub(1) {
                let (ax, ay) = (self.px[k], self.py[k]);
                let (ux, uy) = (self.px[k + 1] - ax, self.py[k + 1] - ay);
                let l = (ux * ux + uy * uy).sqrt();
                if l < 1e-4 {
                    continue;
                }
                for (xi, st) in self.strips.iter().enumerate() {
                    let (tx, ty) = (st[2], st[3]);
                    let den = ux * ty - uy * tx;
                    if den.abs() < 1e-6 {
                        continue;
                    }
                    // (A + t U = C + u T)
                    let (cx, cy) = (st[0] - ax, st[1] - ay);
                    let t = (cx * ty - cy * tx) / den;
                    let u = (cx * uy - cy * ux) / den;
                    if !(0.0..1.0).contains(&t) || u.abs() > st[4] || self.rail_s.len() >= u16::MAX as usize {
                        continue;
                    }
                    let (dx, dy) = (ux / l, uy / l);
                    let cr = dx * ty - dy * tx;
                    let cr = if cr.abs() < 0.3 { 0.3f32.copysign(cr) } else { cr };
                    if self.erail[e] == NONE {
                        self.erail[e] = self.rail_s.len() as u32;
                    }
                    self.erailn[e] = self.erailn[e].saturating_add(1);
                    self.rail_s.push(self.pcum[k] - self.pcum[p0] + t * l);
                    self.rail_k.push((dx * tx + dy * ty) / cr);
                    self.rail_w.push((st[5] + 4.0).max(6.5) / cr.abs());
                    // (walkers stand back from the strip's edge, 2.5 m or more clear of a passing train's side)
                    self.rail_h.push((st[5] + 2.0).max(4.0) / cr.abs());
                    self.rail_x.push(xi as u16);
                }
            }
        }
        if self.rail_shut.len() != self.strips.len() {
            self.rail_shut = vec![0; self.strips.len()];
        }
    }

    /// the crossings' shut flags (one byte a crossing, in set_fine's order)
    pub fn rail_set(&mut self, b: &[u8]) {
        self.rail_shut.clear();
        self.rail_shut.extend_from_slice(b);
        self.rail_shut.resize(self.strips.len(), 0);
    }

    /// the distance from `front` (m along directed edge `de`; below 0 while still on the edge before it) to the nearest
    /// stop line ahead at a crossing shut for a train; f32::MAX if none. Not one it is over already (or a little over at
    /// a crawl, having crept up to it): it goes on across
    /// (`dash`: one that slips past the flag while the train is still a way off, which stops only once it is near)
    #[inline]
    pub fn rail_ahead(&self, de: u32, front: f32, vel: f32, dash: bool) -> f32 {
        let e = (de >> 1) as usize;
        let n = self.erailn.get(e).copied().unwrap_or(0) as usize;
        let mut best = f32::MAX;
        if n == 0 {
            return best;
        }
        let r0 = self.erail[e] as usize;
        for r in r0..r0 + n {
            let sh = self.rail_shut.get(self.rail_x[r] as usize).copied().unwrap_or(0);
            if sh == 0 || (dash && sh == 1) {
                continue;
            }
            let c = if de & 1 == 0 { self.rail_s[r] } else { self.elen[e] - self.rail_s[r] };
            let line = c - self.rail_w[r];
            if front < line - 0.3 || (front < line + 0.6 && vel < 2.0) {
                best = best.min(line - front);
            }
        }
        best
    }

    /// the nearest crossing ahead of `front` (m along directed edge `de`, as rail_ahead) whose stop line it is not over
    /// yet, shut or open: the distances from `front` to that line and to where one in the lane `r` m right of the
    /// road's middle is clear of the track beyond it (the walkers' line on the far side, at the lane's own skew); f32::MAX
    /// if none
    #[inline]
    pub fn rail_next(&self, de: u32, front: f32, vel: f32, r: f32) -> (f32, f32) {
        let e = (de >> 1) as usize;
        let n = self.erailn.get(e).copied().unwrap_or(0) as usize;
        let mut best = (f32::MAX, f32::MAX);
        if n == 0 {
            return best;
        }
        let r0 = self.erail[e] as usize;
        for k in r0..r0 + n {
            let c = if de & 1 == 0 { self.rail_s[k] } else { self.elen[e] - self.rail_s[k] };
            let line = c - self.rail_w[k];
            if (front < line - 0.3 || (front < line + 0.6 && vel < 2.0)) && line - front < best.0 {
                // (the track's middle at the lane: `r` to the right is `r` to the section's right going its way, to its
                // left going against it; either way `-r * rail_k` along the way it goes)
                best = (line - front, c - r * self.rail_k[k] + self.rail_h[k] - front);
            }
        }
        best
    }

    /// where a walker stepping from `s0` to `s1` along section `e`, `q` m to its left, stops for a crossing shut for a
    /// train: the edge of its strip of track, if the step would take them onto it from off it
    #[inline]
    pub fn rail_wait(&self, e: usize, s0: f32, s1: f32, q: f32) -> Option<f32> {
        let n = self.erailn.get(e).copied().unwrap_or(0) as usize;
        if n == 0 || s1 == s0 {
            return None;
        }
        let r0 = self.erail[e] as usize;
        for r in r0..r0 + n {
            if self.rail_shut.get(self.rail_x[r] as usize).copied().unwrap_or(0) == 0 {
                continue;
            }
            let c = self.rail_s[r] + q * self.rail_k[r];
            let h = self.rail_h[r];
            if s1 > s0 && s0 <= c - h + 0.01 && s1 > c - h {
                return Some(c - h);
            }
            if s1 < s0 && s0 >= c + h - 0.01 && s1 < c + h {
                return Some(c + h);
            }
        }
        None
    }

    /// ask the host for this edge's height profile (it comes a step or two later)
    #[inline]
    pub fn want(&mut self, e: usize) {
        if self.eprof[e] == NONE && self.need.len() < 1000 {
            self.eprof[e] = PENDING;
            self.need.push(e as u32);
        }
    }
    #[inline]
    pub fn has_profile(&self, e: usize) -> bool {
        self.eprof[e] < PENDING
    }

    /// The ground under the roads in a box changed (a road chunk's ground laid flat came, changed or went:
    /// src/gen/terrainSampler.ts RoadBed). Every road with a profile that reaches into it: within `live` of (cx, cy),
    /// where vehicles and people may be on it now, it asks for its profile again (`renew`, each once), keeping its old
    /// one until the new one is committed; further out nothing is on it, and it gives its profile up and asks again
    /// when it is next used. None is passed over: when this asked through `need`, which holds 1,000, a camera jump's
    /// burst of tiles (the old place's going, the new place's coming) filled it, the rest kept profiles of the ground
    /// before it was laid flat, and vehicles, walkers and the editor's lines rode up to 10 cm under the road (Makola,
    /// 9 Dec 2026). Returns how many ask again.
    pub fn refresh_box(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, cx: f32, cy: f32, live: f32) -> u32 {
        if self.ebb.len() != self.elen.len() {
            // (each edge's box with its reach, made the first time)
            self.ebb = (0..self.elen.len())
                .map(|e| {
                    let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
                    let (wl, wr) = self.reach(e);
                    let m = wl.max(wr) + 1.0;
                    let mut b = [f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
                    for k in p0..p0 + pn {
                        b[0] = b[0].min(self.px[k] - m);
                        b[1] = b[1].min(self.py[k] - m);
                        b[2] = b[2].max(self.px[k] + m);
                        b[3] = b[3].max(self.py[k] + m);
                    }
                    b
                })
                .collect();
        }
        if self.erenew.len() != self.elen.len().div_ceil(64) {
            // (sections added or taken out by the street paths' edits, which also drop every profile)
            self.erenew.resize(self.elen.len().div_ceil(64), 0);
        }
        let live2 = live * live;
        let mut n = 0;
        for e in 0..self.elen.len() {
            if self.eprof[e] >= PENDING {
                continue;
            }
            let b = self.ebb[e];
            if b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1 {
                continue;
            }
            // (the box's nearest point to (cx, cy))
            let (dx, dy) = ((b[0] - cx).max(cx - b[2]).max(0.0), (b[1] - cy).max(cy - b[3]).max(0.0));
            if dx * dx + dy * dy > live2 {
                self.eprof[e] = NONE;
            } else if self.erenew[e >> 6] & (1 << (e & 63)) == 0 {
                self.erenew[e >> 6] |= 1 << (e & 63);
                self.renew.push(e as u32);
                n += 1;
            }
        }
        n
    }

    /// section `e` is no longer waiting in `renew`
    #[inline]
    fn renew_done(&mut self, e: usize) {
        if let Some(w) = self.erenew.get_mut(e >> 6) {
            *w &= !(1 << (e & 63));
        }
    }

    /// Lay out the sample points of the profiles asked for (at most `max` points this time): `qx`, `qy`, and in `qz`
    /// the deck's height where the road is a deck (the host fills the rest from its terrain; `qh` = the ground as it
    /// was beside a cutting). Three a station: the left edge, the right edge, the centre line. Returns the number of
    /// points.
    pub fn profile_begin(&mut self, max: usize) -> usize {
        self.qx.clear();
        self.qy.clear();
        self.qz.clear();
        self.qh.clear();
        self.qbatch.clear();
        let max = max.min(self.qx.capacity());
        loop {
            // (the roads asked for first: they have no heights; then those in use whose ground changed)
            let (e, asked) = match (self.need.last(), self.renew.last()) {
                (Some(&e), _) => (e as usize, true),
                (None, Some(&e)) => (e as usize, false),
                (None, None) => break,
            };
            if !asked && (e >= self.eprof.len() || self.eprof[e] >= PENDING) {
                // (given up since, or asked for in `need`: nothing to take again)
                self.renew.pop();
                self.renew_done(e);
                continue;
            }
            let n = self.stations(e);
            if self.qx.len() + 3 * n > max {
                if self.qbatch.is_empty() && 3 * n > max {
                    // longer than a batch can hold: it keeps the heights it has (asked for: none)
                    if asked {
                        self.need.pop();
                        self.eprof[e] = NONE;
                    } else {
                        self.renew.pop();
                        self.renew_done(e);
                    }
                    continue;
                }
                break;
            }
            if asked {
                self.need.pop();
            } else {
                self.renew.pop();
                self.renew_done(e);
            }
            let len = self.elen[e];
            let (wl, wr) = self.reach(e);
            let deck = self.eflags[e] & F_DECK != 0;
            let high = (self.eflags[e] & F_HIGH != 0) as u8;
            for k in 0..n {
                let u = len * k as f32 / (n - 1) as f32;
                let a = self.at(e, u);
                let dz = if deck { self.deck_z(e, u) } else { f32::NAN };
                for (sg, w) in [(1.0f32, wl), (-1.0, wr), (0.0, 0.0)] {
                    self.qx.push(a.x - a.ty * sg * w);
                    self.qy.push(a.y + a.tx * sg * w);
                    self.qz.push(dz);
                    self.qh.push(high);
                }
            }
            self.qbatch.push((e as u32, n as u32));
        }
        self.qx.len()
    }

    /// the host has written the heights: keep them, an edge's that is off the road (CROSS_MAX) replaced
    pub fn profile_commit(&mut self) {
        let mut at = 0usize;
        for k in 0..self.qbatch.len() {
            let (e, n) = self.qbatch[k];
            let (wl, wr) = self.reach(e as usize);
            for i in 0..n as usize {
                let o = at + 3 * i;
                let zc = self.qz[o + 2];
                let (zl, zr) = (self.qz[o], self.qz[o + 1]);
                // the rise towards the left seen from each side
                let (pl, pr) = ((zl - zc) / wl.max(0.1), (zc - zr) / wr.max(0.1));
                let fine = self.efine.get(e as usize).copied().unwrap_or(0) != 0;
                let (okl, okr) = (fine || pl.abs() <= CROSS_MAX, fine || pr.abs() <= CROSS_MAX);
                // (kept three a station, left, right, centre, in place: the ground as drawn bends across a wide road, at
                // the terrain mesh's lines, and the centre line is where the wheels mostly are)
                self.qz[o] = if okl { zl } else { zc + (if okr { pr } else { 0.0 }) * wl };
                self.qz[o + 1] = if okr { zr } else { zc - (if okl { pl } else { 0.0 }) * wr };
            }
            let floats = 3 * n as usize;
            if self.prof_used + floats > self.prof.len() {
                // the arena is full: every road gives its profile up and asks again when it is next used
                for p in self.eprof.iter_mut() {
                    *p = NONE;
                }
                for &w in &self.need {
                    self.eprof[w as usize] = PENDING;
                }
                self.prof_used = 0;
            }
            self.prof[self.prof_used..self.prof_used + floats].copy_from_slice(&self.qz[at..at + floats]);
            self.eprof[e as usize] = self.prof_used as u32;
            self.prof_used += floats;
            at += 3 * n as usize;
        }
        self.qbatch.clear();
    }

    /// The surface's height `u` metres along an edge and `q` metres left of its centre line, and the climb along it.
    /// NaN while the edge's profile has not come.
    #[inline]
    pub fn z_at(&self, e: usize, u: f32, q: f32) -> (f32, f32) {
        let o = self.eprof[e];
        if o >= PENDING {
            return (f32::NAN, 0.0);
        }
        let n = self.stations(e);
        let step = self.elen[e] / (n - 1) as f32;
        let t = (u / step).clamp(0.0, (n - 1) as f32 - 1e-3);
        let i = t as usize;
        let f = t - i as f32;
        let p = &self.prof[o as usize + 3 * i..o as usize + 3 * i + 6];
        let (zl, zr, zc) = (p[0] + (p[3] - p[0]) * f, p[1] + (p[4] - p[1]) * f, p[2] + (p[5] - p[2]) * f);
        let (wl, wr) = self.reach(e);
        // (straight from the centre line to each edge: the road's two halves each a plane between stations)
        let z = if q >= 0.0 { zc + (zl - zc) * (q / wl.max(0.1)).min(1.0) } else { zc + (zr - zc) * (-q / wr.max(0.1)).min(1.0) };
        (z, (p[5] - p[2]) / step)
    }

    /// the centre line `s` metres along a directed edge, facing the way of travel
    #[inline]
    pub fn at_de(&self, de: u32, s: f32) -> At {
        let e = (de >> 1) as usize;
        if de & 1 == 0 {
            self.at(e, s)
        } else {
            let mut a = self.at(e, self.elen[e] - s);
            a.tx = -a.tx;
            a.ty = -a.ty;
            a
        }
    }

    /// a point `right` metres to the right of travel, without its height (z NaN)
    #[inline]
    pub fn at_lane_flat(&self, de: u32, s: f32, right: f32) -> At {
        let mut a = self.at_de(de, s);
        a.x += a.ty * right;
        a.y -= a.tx * right;
        a
    }

    /// a point `right` metres to the right of travel
    #[inline]
    pub fn at_lane(&self, de: u32, s: f32, right: f32) -> At {
        let mut a = self.at_de(de, s);
        a.x += a.ty * right;
        a.y -= a.tx * right;
        let e = (de >> 1) as usize;
        let (z, slope) = if de & 1 == 0 { self.z_at(e, s, -right) } else { self.z_at(e, self.elen[e] - s, right) };
        a.z = z;
        a.slope = if de & 1 == 0 { slope } else { -slope };
        a
    }

    /// what a signal approach shows on the signals' clock: 2 green, 1 amber, 0 red; and for how much longer
    #[inline]
    pub fn aspect(&self, ai: u16, t: f32) -> (u8, f32) {
        let k = ai as usize * 3;
        let (cyc, start, green) = (self.appr[k], self.appr[k + 1], self.appr[k + 2]);
        let mut p = (t - start) % cyc;
        if p < 0.0 {
            p += cyc;
        }
        if p < green {
            (2, green - p)
        } else if p < green + self.amber {
            (1, green + self.amber - p)
        } else {
            (0, cyc - p)
        }
    }
}
