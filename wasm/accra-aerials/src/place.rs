//! Where a chunk's aerials stand (the generation worker: src/gen/aerials.ts gathers each building's outline and plan in
//! src/gen/buildingDetail.ts's loop and calls `place` once a chunk). Records in the Props format (src/render/props.ts):
//! type 40, x, y (local m), height, heading (rad clockwise from north), variant.
//!
//! Kobina, 15 Dec 2026: "they're only placed on concrete parts of roofs, fascia boards or sides of buildings never on
//! roofing sheets/tiles or on windows"; the mesh dish "is always placed on concrete roof or concrete parts of roofs. they
//! are very rare"; the small dishes' turn and tilt set at random (never pointing down) and in the editor. So:
//!
//!   a small dish   on a bracket on a wall, on a pier between the facade's windows (the facade shader's own bays:
//!                  src/gen/openings.ts facadeBays, ported here), under the eaves or the slab; on the fascia board of a
//!                  pitched roof that has one and no gutter, again over a pier; on the outer face of a flat or secret
//!                  roof's parapet; or on a post on a flat roof's slab. The record's height is the bracket plate's
//!                  middle (a post's: the plate's, the post let down to the slab by its lift), its heading the wall's
//!                  outward way (a post's: any)
//!   the mesh dish  on its tripod on a flat roof's slab, well in from the edge, on a few houses in a thousand
//!   a Yagi         lashed to a wall at a pier (up past the eaves, standing off them), or on a plate on a flat slab
//!
//! Variant bits: 0-1 model (0 the white dish, 1 the mesh dish, 2 the Yagi, 3 the blue dish). A small dish: 2-7 the
//! post's lift (dm), 8-14 its turn ((deg + 90) / 180 x 127, + to the left seen from above), 15-19 its tilt up (1.5 deg),
//! 20 on a post. A Yagi: 2-7 lift (dm), 8-11 reach (5 cm), 15-16 pole (0 galvanised, 1 timber, 2 rusty steel), 17 on a
//! plate (else lashed to a wall), 19-20 lean (0, 2, 4, 7 deg), 21-22 its way (quarters), 23 bent.
//!
//! The rates are estimates (the worklog lists them).

use crate::rng::rnd;

pub const P: usize = 18;
/// DStv's satellite from Accra (Intelsat 20, 68.5 E): azimuth, deg
pub const DSTV_AZ: f32 = 92.2;
/// the props' id of an aerial (src/render/props.ts PROP.aerial)
pub const TYPE: f32 = 40.0;
pub const M_WHITE: u32 = 0;
pub const M_MESH: u32 = 1;
pub const M_YAGI: u32 = 2;
pub const M_BLUE: u32 = 3;
/// the most a small dish is turned off its wall's outward way (deg) and tilted up (dishes.py YAW_MAX, TILT_MAX)
pub const YAW_MAX: f32 = 55.0;
pub const TILT_MAX: f32 = 40.0;
/// the room a small dish's head sweeps, turned to YAW_MAX and tilted to TILT_MAX, from its bracket plate's middle (m):
/// top, bottom, half width, reach out from the wall (tools/aerials/dishes.py prints them; keep in step)
pub const ROOM: [[f32; 4]; 2] = [[0.447, -0.207, 0.411, 0.844], [0.718, -0.183, 0.495, 1.156]];
/// the mesh dish's reach from its tripod's middle (m)
pub const MESH_REACH: f32 = 1.85;
/// the Yagi's mast off a wall (m) before the overhang
const YAGI_WALL: f32 = crate::models::WALL;
/// roof parts bits (typology.ts PF): a fascia board, a gutter
const PF_FASCIA: u32 = 1;
const PF_GUTTER: u32 = 2;
const ST_FLAT: u32 = 0;
const ST_GABLE: u32 = 2;
const ST_SECRET: u32 = 4;
/// the fascia's outer face this far in from the eave's edge, its middle this far under the eave (roofparts.rs)
const FASCIA_IN: f32 = 0.04;
const FASCIA_MID: f32 = 0.115;
/// a wall dish's head stays this far under the eave (a pitched roof's fascia hangs 0.225 under it) or the slab
const UNDER_FASCIA: f32 = 0.3;
const UNDER_SLAB: f32 = 0.12;

/// dish odds, most dishes, Yagi odds by building type (typology.ts TYP)
fn rates(typ: u32) -> (f32, u32, f32) {
    match typ {
        0 => (0.65, 3, 0.25), 1 => (0.75, 4, 0.30), 2 => (0.60, 2, 0.15), 3 => (0.55, 1, 0.08), 4 => (0.70, 6, 0.15),
        5 => (0.45, 3, 0.20), 6 => (0.20, 1, 0.15), 7 | 8 | 9 => (0.05, 1, 0.0), 10 => (0.05, 1, 0.0), 11 | 12 => (0.15, 1, 0.0),
        13 => (0.20, 1, 0.0), 14 => (0.25, 2, 0.0), 15 => (0.70, 2, 0.0), 16 => (0.10, 1, 0.0), 17 => (0.30, 3, 0.05),
        18 | 19 => (0.25, 2, 0.0), 20 => (0.10, 1, 0.0), 21 => (0.15, 1, 0.0), _ => (0.0, 0, 0.0),
    }
}
/// by the setting (typology.ts CTX: informal, commercial, planned, estate, industrial, sparse): dishes, Yagis
const CTX_DISH: [f32; 6] = [1.0, 0.7, 1.0, 0.85, 0.3, 0.8];
const CTX_YAGI: [f32; 6] = [1.3, 0.6, 1.0, 0.5, 0.3, 0.9];

// ------------------------------------------------------------------ the facade's bays (openings.ts facadeBays)
/// what the facade shader lays along a wall: the margin at each end, the bays, the window's width; `glazed`: a curtain
/// wall (no piers)
pub struct Bays { pub margin: f32, pub nb: f32, pub bw: f32, pub ww: f32, pub glazed: bool }

/// the bays of edge `edge` of a building (`seed`: its seed, of which the kernel takes the low byte), `len` its length
pub fn bays(typ: u32, glass: bool, len: f32, seed: u32, edge: u32) -> Bays {
    let s = seed & 255;
    let hash = (s.wrapping_mul(31).wrapping_add(edge.wrapping_mul(97))) & 255;
    let (hs, sd) = (hash as f32 / 255.0, s as f32 / 255.0);
    let l = (len * 4.0).round().min(255.0) * 0.25;
    let tower = typ == 16 || glass;
    let inst = matches!(typ, 13 | 14 | 15 | 17 | 18 | 19 | 24 | 25);
    let arch = matches!(typ, 11 | 12);
    let margin = if tower { 0.0 } else { 0.55 + 0.45 * hs };
    let usable = (l - 2.0 * margin).max(0.0);
    let bw0 = if tower { 1.5 } else if inst { 2.7 + 0.9 * sd } else if arch { 3.4 + 1.2 * sd } else { 2.6 + 1.3 * sd };
    let nb = (usable / bw0 + 0.5).floor().max(1.0);
    let bw = usable / nb;
    let ww = if tower { bw } else if inst { bw - (0.5 + 0.4 * sd) } else if arch { 1.05 } else { (bw * (0.34 + 0.14 * sd)).clamp(0.8, 1.55) };
    Bays { margin, nb, bw, ww, glazed: tower }
}

impl Bays {
    /// the solid wall between windows: each pier's middle along the wall (m from its start) and its width, the corners'
    /// first and last
    pub fn piers(&self, len: f32, out: &mut Vec<(f32, f32)>) {
        out.clear();
        if self.glazed || len < 1.0 { return; }
        let side = (self.bw - self.ww) * 0.5;
        let corner = self.margin + side;
        out.push((corner * 0.5, corner));
        for k in 1..self.nb as u32 { out.push((self.margin + k as f32 * self.bw, 2.0 * side)); }
        out.push((len - corner * 0.5, corner));
    }
}

// ------------------------------------------------------------------ the outline
struct Ring<'a> { v: &'a [f32], n: usize, ccw: bool, bb: [f32; 4] }

impl<'a> Ring<'a> {
    fn new(v: &'a [f32]) -> Ring<'a> {
        let n = v.len() / 2;
        let mut a = 0.0;
        let mut bb = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        for i in 0..n {
            let j = (i + 1) % n;
            a += v[2 * i] * v[2 * j + 1] - v[2 * j] * v[2 * i + 1];
            bb[0] = bb[0].min(v[2 * i]); bb[1] = bb[1].min(v[2 * i + 1]);
            bb[2] = bb[2].max(v[2 * i]); bb[3] = bb[3].max(v[2 * i + 1]);
        }
        Ring { v, n, ccw: a > 0.0, bb }
    }
    fn p(&self, i: usize) -> (f32, f32) { (self.v[2 * (i % self.n)], self.v[2 * (i % self.n) + 1]) }
    /// inside, and the distance to the outline
    fn inside(&self, x: f32, y: f32) -> (bool, f32) {
        let (mut inside, mut near) = (false, f32::MAX);
        for i in 0..self.n {
            let (ax, ay) = self.p(i);
            let (bx, by) = self.p(i + self.n - 1);
            if (ay > y) != (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax { inside = !inside; }
            let (dx, dy) = (bx - ax, by - ay);
            let l2 = (dx * dx + dy * dy).max(1e-9);
            let u = (((x - ax) * dx + (y - ay) * dy) / l2).clamp(0.0, 1.0);
            near = near.min((x - ax - dx * u).hypot(y - ay - dy * u));
        }
        (inside, near)
    }
    /// edge i: its start, unit direction, length, outward normal and the normal's heading (rad clockwise from north)
    fn edge(&self, i: usize) -> ([f32; 2], [f32; 2], f32, [f32; 2], f32) {
        let (ax, ay) = self.p(i);
        let (bx, by) = self.p(i + 1);
        let l = (bx - ax).hypot(by - ay).max(1e-6);
        let (tx, ty) = ((bx - ax) / l, (by - ay) / l);
        let (nx, ny) = if self.ccw { (ty, -tx) } else { (-ty, tx) };
        ([ax, ay], [tx, ty], l, [nx, ny], nx.atan2(ny))
    }
}

/// wrapped to -180..180 (deg)
fn wrap(d: f32) -> f32 { (d + 180.0).rem_euclid(360.0) - 180.0 }

struct Ctx<'a> {
    r: Ring<'a>,
    /// what else stands on the slab (x, y, radius)
    obst: &'a [f32],
    seed: u32,
    salt: u32,
    taken: Vec<[f32; 2]>,
    piers: Vec<(f32, f32)>,
}

impl<'a> Ctx<'a> {
    fn u(&mut self) -> f32 { self.salt += 1; rnd(self.seed, 600 + self.salt) }
    fn free(&self, x: f32, y: f32, gap: f32) -> bool { self.taken.iter().all(|s| (s[0] - x).hypot(s[1] - y) >= gap) }
    /// clear of the slab's other props by `reach` past their own room
    fn clear(&self, x: f32, y: f32, reach: f32) -> bool { self.obst.chunks_exact(3).all(|o| (o[0] - x).hypot(o[1] - y) >= o[2] + reach) }
    /// a point on the slab at least `inset` in from the outline and at most `most` in, clear of the others by `gap` and
    /// of the slab's other props by `gap` too
    fn sample(&mut self, inset: f32, most: f32, gap: f32, tries: u32) -> Option<(f32, f32, f32)> {
        let bb = self.r.bb;
        for _ in 0..tries {
            let x = bb[0] + self.u() * (bb[2] - bb[0]);
            let y = bb[1] + self.u() * (bb[3] - bb[1]);
            let (inside, d) = self.r.inside(x, y);
            if inside && d >= inset && d <= most && self.free(x, y, gap) && self.clear(x, y, gap.max(0.6)) { return Some((x, y, d)); }
        }
        None
    }
    /// a pier on wall `e` at least `width` wide, clear of the others: its point on the wall, the wall's normal and heading
    fn pier(&mut self, e: usize, typ: u32, glass: bool, width: f32) -> Option<([f32; 2], [f32; 2], f32)> {
        let (a, t, l, nn, h) = self.r.edge(e);
        let b = bays(typ, glass, l, self.seed, e as u32);
        let mut piers = std::mem::take(&mut self.piers);
        b.piers(l, &mut piers);
        let n = piers.len();
        let mut out = None;
        if n > 0 {
            let start = (self.u() * n as f32) as usize;
            for k in 0..n {
                let (u, w) = piers[(start + k) % n];
                if w < width { continue; }
                let (x, y) = (a[0] + t[0] * u, a[1] + t[1] * u);
                if !self.free(x, y, 1.2) { continue; }
                out = Some(([x, y], nn, h));
                break;
            }
        }
        self.piers = piers;
        out
    }
}

/// a small dish's variant
fn dish_variant(model: u32, lift: f32, yaw: f32, tilt: f32, post: bool) -> f32 {
    let l = (lift * 10.0).round().clamp(0.0, 63.0) as u32;
    let y = ((yaw.clamp(-90.0, 90.0) + 90.0) / 180.0 * 127.0).round() as u32;
    let t = (tilt.clamp(0.0, TILT_MAX) / 1.5).round().min(31.0) as u32;
    (model | l << 2 | y << 8 | t << 15 | (post as u32) << 20) as f32
}

/// a Yagi's variant
#[allow(clippy::too_many_arguments)]
fn yagi_variant(lift: f32, reach: f32, pole: u32, plate: bool, lean: u32, way: u32, bent: bool) -> f32 {
    let l = (lift * 10.0).round().clamp(0.0, 63.0) as u32;
    let r = (reach * 20.0).round().clamp(0.0, 15.0) as u32;
    (M_YAGI | l << 2 | r << 8 | pole << 15 | (plate as u32) << 17 | lean << 19 | way << 21 | (bent as u32) << 23) as f32
}

fn pick(u: f32, odds: &[f32]) -> u32 {
    let mut acc = 0.0;
    for (i, o) in odds.iter().enumerate() { acc += o; if u < acc { return i as u32; } }
    (odds.len() - 1) as u32
}

/// `rings`: every building's outline (x, y local m) one after the other, `ring_len` their vertex counts; `params` P a
/// building: type, setting, roof style, eave (or deck) height, ground, pitch, most rise, parapet, storeys, overhang,
/// area, the editor's dish count (-1 by the rates), its Yagi (-1 by the rates, 0 none, 1 one), drawn by an authored spec
/// (1: none here), its roof's parts (PF bits: fascia 1, gutter 2), glass walls (1), the editor's dish turn (deg off the
/// wall's outward way; under -500 at random) and tilt (deg; under 0 at random); `seeds` and `walls` (the walls no dish
/// is bracketed to: shared ones and the front door's) one a building; `obst` what else stands on the slabs (x, y,
/// radius), `obst_len` how many a building. `share`: of the rates
#[allow(clippy::too_many_arguments)]
pub fn place(rings: &[f32], ring_len: &[u16], params: &[f32], seeds: &[u32], walls: &[u32], obst: &[f32], obst_len: &[u16], share: f32) -> Vec<f32> {
    let mut out = Vec::new();
    let (mut at, mut ob) = (0usize, 0usize);
    for (b, &len) in ring_len.iter().enumerate() {
        let n = len as usize;
        let v = &rings[at * 2..(at + n) * 2];
        at += n;
        let no = obst_len.get(b).copied().unwrap_or(0) as usize;
        let o = obst.get(ob * 3..(ob + no) * 3).unwrap_or(&[]);
        ob += no;
        let p = &params[b * P..b * P + P];
        if n < 3 || p[13] > 0.5 || p[10] < 12.0 { continue; }
        building(&mut out, v, p, seeds[b], walls[b], o, share);
    }
    out
}

fn building(out: &mut Vec<f32>, v: &[f32], p: &[f32], seed: u32, walls: u32, obst: &[f32], share: f32) {
    let typ = p[0] as u32;
    let ctx = (p[1] as usize).min(5);
    let style = p[2] as u32;
    let (y_eave, g, pitch, max_rise, parapet, floors, overhang, area) = (p[3], p[4], p[5].clamp(0.08, 0.3), p[6], p[7], p[8].max(1.0), p[9], p[10]);
    let (force_dish, force_yagi) = (p[11], p[12]);
    let parts = p[14] as u32;
    let glass = p[15] > 0.5;
    let (edit_yaw, edit_tilt) = (p[16], p[17]);
    let slab = style == ST_FLAT;
    let flat = slab || style >= ST_SECRET;
    let fascia = !flat && parts & PF_FASCIA != 0 && parts & PF_GUTTER == 0;
    let (pd, most, py) = rates(typ);
    let mut c = Ctx { r: Ring::new(v), obst, seed, salt: 0, taken: Vec::new(), piers: Vec::new() };
    // how many dishes: the households of a compound, the flats of a block
    let dishes = if force_dish >= 0.0 { force_dish as u32 } else if c.u() < pd * CTX_DISH[ctx] * share {
        let room = if area < 60.0 { 1 } else if area < 110.0 { 2 } else if area < 150.0 { 3 } else { most };
        let k = match typ {
            4 => 2 + (c.u() * (most - 1) as f32) as u32,
            _ if most > 1 => 1 + pick(c.u(), &[0.4, 0.3, 0.2, 0.1]),
            _ => 1,
        };
        k.min(most.max(1)).min(room)
    } else { 0 };
    let informal = ctx == 0;
    // the walls a bracket may go on (not shared, not the front door's), and those facing the satellite
    let mut east: Vec<usize> = Vec::new();
    let mut open: Vec<usize> = Vec::new();
    let mut longest = 0.0f32;
    for i in 0..c.r.n { longest = longest.max(c.r.edge(i).2); }
    for i in 0..c.r.n {
        if i < 32 && (walls >> i) & 1 == 1 { continue; }
        let (_, _, l, _, h) = c.r.edge(i);
        if l < 2.0 { continue; }
        open.push(i);
        if wrap(h.to_degrees() - DSTV_AZ).abs() <= 100.0 { east.push(i); }
    }
    let wall_top = y_eave - g;
    for _ in 0..dishes {
        let model = if c.u() < 0.45 { M_WHITE } else { M_BLUE };
        let room = ROOM[(model == M_BLUE) as usize];
        let (top, bottom, half) = (room[0], room[1], room[2]);
        // its tilt: up from upright, mostly a little (never down)
        let tilt = if edit_tilt >= 0.0 { edit_tilt.min(TILT_MAX) } else { 22.0 * c.u().powf(1.6) };
        // the mount: a post on the slab, the parapet's face, the fascia, the wall
        let u = c.u();
        let mount = if slab && u < 0.3 { 3 } else if flat && parapet >= 0.3 && u < 0.55 { 2 } else if fascia && u < 0.5 { 1 } else { 0 };
        if mount == 3 {
            // a post on the slab, a metre or two in from its edge, the dish over the parapet
            let Some((x, y, _)) = c.sample(0.5, 2.2, 1.4, 16) else { continue };
            let lift = (parapet.max(0.0) + 0.15 - bottom).max(0.45) + 0.4 * c.u();
            let yaw = if edit_yaw > -500.0 { edit_yaw.clamp(-YAW_MAX, YAW_MAX) } else { 0.0 };
            // (on a post the whole mount turns: its heading is the dish's way, often towards the satellite)
            let head = if c.u() < 0.5 { DSTV_AZ + (c.u() - 0.5) * 30.0 } else { c.u() * 360.0 };
            c.taken.push([x, y]);
            out.extend_from_slice(&[TYPE, x, y, y_eave + lift, head.to_radians(), dish_variant(model, lift, yaw, tilt, true)]);
            continue;
        }
        let list = if !east.is_empty() && c.u() < 0.6 { &east } else { &open };
        if list.is_empty() { continue; }
        let e = list[(c.u() * list.len() as f32) as usize % list.len()];
        // (a gable end has barge boards, no fascia: on a gable roof the fascia runs along the long walls)
        if mount == 1 && style == ST_GABLE && c.r.edge(e).2 < 0.6 * longest { continue; }
        let Some((w, nn, h)) = c.pier(e, typ, glass, 2.0 * half + 0.1) else { continue };
        let (off, y) = match mount {
            // on the fascia, at the overhang's edge
            1 => ((overhang - FASCIA_IN).max(0.0), y_eave - FASCIA_MID),
            // on the parapet's face, its plate near the top
            2 => (0.0, y_eave + parapet - 0.15),
            // on the wall: the top storey (or a lower one, now and then), the head under the eaves or the slab, its
            // bottom over a walker's head
            _ => {
                let fl = (wall_top / 3.0).floor().clamp(1.0, floors);
                let k = if fl >= 2.0 && c.u() < 0.3 { 1.0 + (c.u() * (fl - 1.0)).floor() } else { fl };
                let ceil = if k >= fl { wall_top - if flat { UNDER_SLAB } else { UNDER_FASCIA } } else { k * 3.0 - 0.3 };
                let yy = (ceil - top).min(ceil - top - 0.3 * c.u());
                if yy + bottom < 1.9 { continue; }
                (0.0, g + yy)
            }
        };
        // its turn: towards the satellite now and then (as installed), else any within its bracket's reach
        let yaw = if edit_yaw > -500.0 {
            edit_yaw.clamp(-YAW_MAX, YAW_MAX)
        } else {
            let aim = wrap(h.to_degrees() - DSTV_AZ);
            if aim.abs() <= YAW_MAX && c.u() < 0.45 { (aim + (c.u() - 0.5) * 14.0).clamp(-YAW_MAX, YAW_MAX) } else { (c.u() * 2.0 - 1.0) * 50.0 }
        };
        c.taken.push(w);
        out.extend_from_slice(&[TYPE, w[0] + nn[0] * off, w[1] + nn[1] * off, y, h, dish_variant(model, 0.0, yaw, tilt, false)]);
    }
    // a Yagi for the terrestrial channels (GOtv's DVB-T2 and the free ones): lashed to a wall at a pier, up past the
    // eaves standing off them, or on a plate on a flat slab
    let yagis = if force_yagi >= 0.0 { force_yagi as u32 } else if c.u() < py * CTX_YAGI[ctx] * share { 1 + (typ == 1 && c.u() < 0.2) as u32 } else { 0 };
    for _ in 0..yagis {
        let pole = pick(c.u(), if informal { &[0.3, 0.6, 0.1] } else { &[0.55, 0.35, 0.1] });
        let bent = c.u() < 0.25;
        let lean = if c.u() < 0.4 { 1 + pick(c.u(), &[0.5, 0.3, 0.2]) } else { 0 };
        let way = (c.u() * 4.0) as u32 & 3;
        if slab && c.u() < 0.6 {
            let Some((x, y, _)) = c.sample(0.4, 3.0, 1.2, 12) else { continue };
            c.taken.push([x, y]);
            out.extend_from_slice(&[TYPE, x, y, y_eave, c.u() * 6.2832, yagi_variant(0.6 + 1.8 * c.u(), 0.0, pole, true, lean, way, bent)]);
            continue;
        }
        if open.is_empty() { continue; }
        let e = open[(c.u() * open.len() as f32) as usize % open.len()];
        let Some((w, nn, h)) = c.pier(e, typ, glass, 0.3) else { continue };
        let reach = if flat { 0.05 } else { (overhang + 0.15 - YAGI_WALL).max(0.0) };
        let base = (y_eave - 1.0).max(g + 1.0);
        // (over a pitched roof, up past its ridge: the farthest way in times the pitch, to the most rise)
        let deep = c.sample(0.5, 1e9, 0.0, 10).map_or(1.5, |s| s.2);
        let ridge = if flat { y_eave + parapet.max(0.0) } else { y_eave + (deep * pitch).min(if max_rise > 0.0 { max_rise } else { 3.0 }) };
        let lift = (ridge + 1.2 + 1.2 * c.u() - base - crate::models::YAGI_BOOM).max(0.5);
        c.taken.push(w);
        let off = YAGI_WALL + reach;
        out.extend_from_slice(&[TYPE, w[0] + nn[0] * off, w[1] + nn[1] * off, base, h, yagi_variant(lift, reach, pole, false, lean.min(1), way, bent)]);
    }
    // the old mesh dish on its tripod, on a flat slab well in from the edge (the C-band dishes of the 1990s and 2000s;
    // mostly in the planned areas)
    let old_p = if ctx == 2 || ctx == 3 { 0.008 } else { 0.0025 };
    if slab && matches!(typ, 0..=4) && area >= 100.0 && force_dish < 0.0 && c.u() < old_p * share {
        if let Some((x, y, _)) = c.sample(MESH_REACH + 0.2, 1e9, MESH_REACH, 16) {
            out.extend_from_slice(&[TYPE, x, y, y_eave, c.u() * 6.2832, M_MESH as f32]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn square(w: f32) -> Vec<f32> { vec![0.0, 0.0, w, 0.0, w, w, 0.0, w] }
    /// type, setting, style, eave, ground, pitch, rise, parapet, floors, overhang, area, dishes, yagi, kern, parts,
    /// glass, yaw, tilt
    fn params(style: f32, parapet: f32, parts: f32, dishes: f32) -> [f32; P] {
        [1.0, 0.0, style, 3.2, 0.0, 0.2, 2.6, parapet, 1.0, 0.4, 196.0, dishes, -1.0, 0.0, parts, 0.0, -999.0, -1.0]
    }

    /// which wall of a `w` square a point on it is on, and how far along
    fn on_wall(x: f32, y: f32, w: f32) -> (u32, f32) {
        if y.abs() < 0.01 { (0, x) } else if (x - w).abs() < 0.01 { (1, y) } else if (y - w).abs() < 0.01 { (2, w - x) } else { (3, w - y) }
    }

    #[test]
    fn dishes_go_on_piers_not_windows() {
        // a pitched roof with no fascia: every small dish on a wall, its head's sweep clear of the windows either side
        // and under the fascia
        let ring = square(14.0);
        let mut found = 0;
        for seed in 0..300u32 {
            let s = seed.wrapping_mul(2654435761);
            for k in place(&ring, &[4], &params(1.0, 0.0, 0.0, 3.0), &[s], &[0], &[], &[], 1.0).chunks_exact(6) {
                let var = k[5] as u32;
                let model = var & 3;
                if model == M_YAGI { continue; }
                assert!(model == M_WHITE || model == M_BLUE);
                assert_eq!(var >> 20 & 1, 0, "no posts on a pitched roof");
                let (e, u) = on_wall(k[1], k[2], 14.0);
                let b = bays(1, false, 14.0, s, e);
                let half = ROOM[(model == M_BLUE) as usize][2];
                let x0 = u - b.margin;
                let bay = (x0 / b.bw).floor().clamp(0.0, b.nb - 1.0);
                let mid = b.margin + (bay + 0.5) * b.bw;
                let gap = (u - mid).abs() - b.ww * 0.5;
                assert!(gap >= half - 1e-3, "{k:?} gap {gap} half {half}");
                assert!(k[3] + ROOM[(model == M_BLUE) as usize][0] <= 3.2 - UNDER_FASCIA + 1e-3, "{k:?}");
                found += 1;
            }
        }
        assert!(found > 200, "{found}");
    }

    #[test]
    fn fascia_dishes_sit_on_the_board() {
        let ring = square(14.0);
        let mut found = 0;
        for seed in 0..300u32 {
            for k in place(&ring, &[4], &params(1.0, 0.0, 1.0, 3.0), &[seed.wrapping_mul(2654435761)], &[0], &[], &[], 1.0).chunks_exact(6) {
                if k[5] as u32 & 3 == M_YAGI || (k[3] - (3.2 - FASCIA_MID)).abs() > 1e-4 { continue; }
                // out by the overhang less the board's inset
                let d = [k[1], k[2], 14.0 - k[1], 14.0 - k[2]].iter().fold(f32::MAX, |a, &b| a.min(b.abs()));
                assert!((d - 0.36).abs() < 1e-3, "{k:?}");
                found += 1;
            }
        }
        assert!(found > 50, "{found}");
        // with a gutter on the board, none there
        for seed in 0..300u32 {
            for k in place(&ring, &[4], &params(1.0, 0.0, 3.0, 3.0), &[seed], &[0], &[], &[], 1.0).chunks_exact(6) {
                assert!((k[3] - (3.2 - FASCIA_MID)).abs() > 1e-4, "{k:?}");
            }
        }
    }

    #[test]
    fn slabs_take_posts_and_mesh_dishes_are_rare() {
        let ring = square(16.0);
        let (mut posts, mut mesh, mut n) = (0, 0, 0);
        for seed in 0..4000u32 {
            let mut p = params(0.0, 0.6, 0.0, -1.0);
            p[1] = 2.0;
            p[10] = 256.0;
            n += 1;
            for k in place(&ring, &[4], &p, &[seed.wrapping_mul(2654435761)], &[0], &[], &[], 1.0).chunks_exact(6) {
                let var = k[5] as u32;
                if var & 3 == M_MESH {
                    mesh += 1;
                    assert!(k[1] > MESH_REACH && k[1] < 16.0 - MESH_REACH && k[2] > MESH_REACH && k[2] < 16.0 - MESH_REACH, "{k:?}");
                    assert_eq!(k[3], 3.2);
                } else if var & 3 != M_YAGI && var >> 20 & 1 == 1 {
                    posts += 1;
                    let lift = ((var >> 2) & 63) as f32 * 0.1;
                    assert!((k[3] - (3.2 + lift)).abs() < 0.06, "{k:?}");
                }
            }
        }
        assert!(posts > 100, "{posts}");
        assert!(mesh > 5 && (mesh as f32) < n as f32 * 0.02, "{mesh} of {n}");
    }

    #[test]
    fn the_editor_sets_count_turn_and_tilt() {
        let ring = square(12.0);
        let mut p = params(1.0, 0.0, 0.0, 0.0);
        p[12] = 0.0;
        for seed in 0..50 { assert!(place(&ring, &[4], &p, &[seed], &[0], &[], &[], 1.0).is_empty()); }
        p[11] = 2.0; p[16] = 30.0; p[17] = 12.0;
        let mut n = 0;
        for seed in 0..50 {
            for k in place(&ring, &[4], &p, &[seed], &[0], &[], &[], 1.0).chunks_exact(6) {
                let var = k[5] as u32;
                let yaw = ((var >> 8) & 127) as f32 / 127.0 * 180.0 - 90.0;
                let tilt = ((var >> 15) & 31) as f32 * 1.5;
                assert!((yaw - 30.0).abs() < 1.0 && (tilt - 12.0).abs() < 0.8, "{yaw} {tilt}");
                n += 1;
            }
        }
        assert!(n > 60, "{n}");
    }

    #[test]
    fn slab_props_are_kept_clear() {
        // a tank in the middle of every slab, a stair room in a corner: no post, Yagi plate or mesh dish within reach
        let ring = square(16.0);
        let obst = [8.0f32, 8.0, 0.85, 3.0, 3.0, 2.0];
        let mut n = 0;
        for seed in 0..3000u32 {
            let mut p = params(0.0, 0.6, 0.0, -1.0);
            p[1] = 2.0;
            p[10] = 256.0;
            for k in place(&ring, &[4], &p, &[seed.wrapping_mul(2654435761)], &[0], &obst, &[2], 1.0).chunks_exact(6) {
                let var = k[5] as u32;
                let reach = match var & 3 { M_MESH => MESH_REACH, M_YAGI if var >> 17 & 1 == 1 => 0.6, M_WHITE | M_BLUE if var >> 20 & 1 == 1 => 0.6, _ => continue };
                for o in obst.chunks_exact(3) { assert!((o[0] - k[1]).hypot(o[1] - k[2]) >= o[2] + reach - 1e-3, "{k:?} by {o:?}"); }
                n += 1;
            }
        }
        assert!(n > 100, "{n}");
    }

    #[test]
    fn random_tilt_never_points_down() {
        let ring = square(14.0);
        for seed in 0..500u32 {
            for k in place(&ring, &[4], &params(0.0, 0.6, 0.0, 3.0), &[seed], &[0], &[], &[], 1.0).chunks_exact(6) {
                let var = k[5] as u32;
                if var & 3 == M_WHITE || var & 3 == M_BLUE {
                    let tilt = ((var >> 15) & 31) as f32 * 1.5;
                    assert!((0.0..=TILT_MAX).contains(&tilt));
                    let yaw = ((var >> 8) & 127) as f32 / 127.0 * 180.0 - 90.0;
                    assert!(yaw.abs() <= YAW_MAX + 1.0, "{yaw}");
                }
            }
        }
    }

    #[test]
    fn no_dish_on_a_shared_wall_or_a_curtain_wall() {
        let ring = square(14.0);
        for seed in 0..200u32 {
            // walls 0, 1, 2 shared: only wall 3 (x = 0) may carry a bracket
            for k in place(&ring, &[4], &params(1.0, 0.0, 0.0, 3.0), &[seed], &[0b0111], &[], &[], 1.0).chunks_exact(6) {
                assert!(k[1] < 0.5, "{k:?}");
            }
            let mut p = params(1.0, 0.0, 0.0, 3.0);
            p[15] = 1.0;
            p[12] = 0.0;
            assert!(place(&ring, &[4], &p, &[seed], &[0], &[], &[], 1.0).is_empty());
        }
    }
}
