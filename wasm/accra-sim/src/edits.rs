//! The street paths edited in the editor (Kobina, 9 Dec 2026: "the paths cars and people follow to drive and walk in
//! traffic and signals are invisible to me hence I can't also edit them manually when I want to"). The editor draws
//! the lane graph near the camera (`paths_near`) and its edits (src/editor/modules/streetPaths.tsx, saved in
//! world.json `paths`) are laid over the city's graph here, at load and again whenever one changes: no bake.
//!
//! What can change: a road section's lanes each way, its standing (the priority where roads meet), its width, its
//! sidewalks and the sides people walk, its stop lines, its marked crossings, its line (its points between its ends),
//! the way it runs; a junction (node) moved, every section there following; a section taken out (nobody drives or walks
//! it); new sections drawn (for vehicles, or for people only), their ends joined to a junction or to a road they end
//! on (that road split there); the walking spots away from the roads (markets, yards) and the links between them,
//! moved, added and taken out.
//!
//! A section is found by its key: where its two ends and its middle point were after the new sections were laid and
//! before anything was moved (`Key`), so an edit still finds its section after the lane graph is made again by the
//! pipeline, as long as that road's ends stay where they were. Nodes and walking spots are found by where they were.
//!
//! How: the city's graph is copied once, the first time there are edits (about 12 MB for the whole city); every apply
//! starts from that copy and lays every edit again, in order, then the graph's derived tables are made again
//! (`Graph::build`). The simulation then starts its vehicles and people afresh (lib.rs `paths_edit`).
//!
//! Cost: nothing a step. An apply is two builds of the graph and the copy: measured in examples/pathcheck.rs.

use std::collections::HashMap;

use crate::graph::{Graph, F_DECK, F_KERB_L, F_KERB_R, F_ONEWAY, NO_SIG};
use crate::util::NONE;

/// a node moved: [op, was x, was y, x, y]
pub const OP_NODE: u32 = 1;
/// a section changed: [op, key (a x, a y, b x, b y, middle x, middle y), turned round, lanes along, lanes back,
/// standing, half width, sidewalk left, right, nobody walks left, right, taken out, stop line along, back, walking band
/// left nearest, farthest, right nearest, farthest (m from the centre line), where nobody crosses (bits: 1 at its first
/// end, 2 at its last, 4 anywhere along it), then the crossings (a count, NaN = as they are, then metres along), then
/// its points between its ends (a count, NaN = as they are, then x, y)]. NaN = as it is. Its sides and ends as the
/// section runs once turned round
pub const OP_EDGE: u32 = 2;
/// a new section: [op, lanes along, back, standing, half width, sidewalk left, right, nobody walks left, right, walking
/// band left nearest, farthest, right nearest, farthest, where nobody crosses, crossings (count, metres along), points
/// (count, x, y)]
pub const OP_ADD: u32 = 3;
/// a walking spot: [op, was x, was y (NaN: a new one), x, y, kind, taken out]
pub const OP_SPOT: u32 = 4;
/// a link between two walking spots (where they are now): [op, a x, a y, b x, b y, taken out]
pub const OP_LINK: u32 = 5;
/// a lane's line: [op, key, way (0 along the section as it runs, 1 back), lane, points (count, x, y)]: the lane's middle
/// runs through the points, as far from the centre line at each as they are, in between as their distances along
pub const OP_LANE: u32 = 6;
/// a turn through a junction vehicles may not take: [op, arriving section's key, way, leaving section's key, way, not
/// allowed]
pub const OP_TURN: u32 = 7;

const EDGE_FIXED: usize = 24;
const ADD_FIXED: usize = 14;
/// an end drawn this near a node joins it (m)
const JOIN_NODE: f32 = 0.75;
/// an end drawn this near a road's centre line (and not near a node) splits it there and joins it (m)
const JOIN_ROAD: f32 = 2.5;
/// a key's point is matched within this (m)
const KEY_REACH: f32 = 0.6;
/// a walking spot is found within this of where it was (m)
const SPOT_REACH: f32 = 0.5;

/// the city's graph as traffic.bin had it, before any edit
#[derive(Default)]
pub struct CityCopy {
    ne: usize,
    nn: usize,
    nx: Vec<f32>,
    ny: Vec<f32>,
    ea: Vec<u32>,
    eb: Vec<u32>,
    ep0: Vec<u32>,
    epn: Vec<u16>,
    ecls: Vec<u8>,
    eflags: Vec<u8>,
    elf: Vec<u8>,
    elb: Vec<u8>,
    ehw: Vec<f32>,
    esh: Vec<f32>,
    esw: Vec<[f32; 2]>,
    ebuilt: Vec<u8>,
    enowalk: Vec<u8>,
    ekind: Vec<u8>,
    eroom: Vec<[u8; 2]>,
    px: Vec<f32>,
    py: Vec<f32>,
    pz: Vec<f32>,
    ph: Vec<u8>,
    cross: Vec<(u32, f32)>,
    wx: Vec<f32>,
    wy: Vec<f32>,
    wz: Vec<f32>,
    wkind: Vec<u8>,
    links: Vec<(u32, u32)>,
    /// the grid of the city's sections (a restore puts it back rather than making it again)
    grid: crate::graph::Grid,
    // The tables `Graph::build` derives, as the city's graph had them (made once, at the first apply, from the stop
    // lines as they then were: `sig`). An apply starts from these and redoes only the sections it changed and the
    // junctions at their ends (`rebuild`), not the whole city.
    pcum: Vec<f32>,
    elen: Vec<f32>,
    noff: Vec<u32>,
    nadj: Vec<u32>,
    nang: Vec<f32>,
    nrad: Vec<f32>,
    de_ctl: Vec<u8>,
    nmerge: Vec<bool>,
    wgrid: crate::graph::Grid,
    sig: Vec<[u16; 2]>,
}

/// what the edits have made of the graph, beside it
#[derive(Default)]
pub struct EditState {
    pub city: Option<Box<CityCopy>>,
    /// the keys of the sections that are not the city's as it was (a split road's pieces, the new sections): where
    /// their ends and middle were when the new sections had been laid, and their two nodes then. A city section's key
    /// is where it was in the city (`key_of`)
    pub ekey_moved: HashMap<u32, Key>,
    pub ekey_new: Vec<Key>,
    /// per section: -1 the city's, k the k-th new section (its record's order among the new ones), -2 a piece of a
    /// road a new section split
    pub eorigin: Vec<i32>,
    /// the walking spots taken out (nobody stands there or walks to it)
    pub wgone: Vec<u32>,
    /// the city's stop lines as they were on the sections the last apply changed (split, turned round, moved)
    sig_was: Vec<(u32, [u16; 2], [f32; 2])>,
    /// the sections this apply changed in any way (settings, ends, line; the new ones), and of those the ones whose
    /// line was laid again (`set_pts`): what `rebuild` redoes, and what the grid of the sections is patched with
    dirty: Vec<u32>,
    relaid: Vec<u32>,
    /// this apply has walking spots placed, moved or taken out (their grid is made again)
    spots: bool,
    /// the stop lines as the last full build (the load's) found them
    pub built_sig: Vec<[u16; 2]>,
}

/// a section's key: where its first and last end and its middle point were, and its two nodes then
#[derive(Clone, Copy, Default)]
pub struct Key {
    pub k: [f32; 6],
    pub a: u32,
    pub b: u32,
}

#[inline]
fn keep(v: f32) -> bool {
    v.is_nan()
}

impl Graph {
    fn city_copy(&self) -> CityCopy {
        let mut cross = Vec::with_capacity(self.cross_s.len());
        for e in 0..self.ea.len() {
            if self.ecross[e] != NONE {
                let c0 = self.ecross[e] as usize;
                for c in c0..c0 + self.ecrossn[e] as usize {
                    cross.push((e as u32, self.cross_s[c]));
                }
            }
        }
        let mut links = Vec::with_capacity(self.wadj.len() / 2);
        for a in 0..self.wx.len() {
            for q in self.woff[a] as usize..self.woff[a + 1] as usize {
                let b = self.wadj[q];
                if (a as u32) < b {
                    links.push((a as u32, b));
                }
            }
        }
        CityCopy {
            ne: self.ea.len(),
            nn: self.nx.len(),
            nx: self.nx.clone(),
            ny: self.ny.clone(),
            ea: self.ea.clone(),
            eb: self.eb.clone(),
            ep0: self.ep0.clone(),
            epn: self.epn.clone(),
            ecls: self.ecls.clone(),
            eflags: self.eflags.clone(),
            elf: self.elf.clone(),
            elb: self.elb.clone(),
            ehw: self.ehw.clone(),
            esh: self.esh.clone(),
            esw: self.esw.clone(),
            ebuilt: self.ebuilt.clone(),
            enowalk: self.enowalk.clone(),
            ekind: self.ekind.clone(),
            eroom: self.eroom.clone(),
            px: self.px.clone(),
            py: self.py.clone(),
            pz: self.pz.clone(),
            ph: self.ph.clone(),
            cross,
            wx: self.wx.clone(),
            wy: self.wy.clone(),
            wz: self.wz.clone(),
            wkind: self.wkind.clone(),
            links,
            grid: self.grid.clone(),
            ..Default::default()
        }
    }

    /// the derived tables as the city's graph has them, kept in the copy, with the stop lines they were built for (the
    /// load's: a light placed since has its junctions redone by `rebuild`, as a full build would)
    fn keep_derived(&mut self) {
        let mut c = self.ed.city.take().expect("no copy");
        c.pcum = self.pcum.clone();
        c.elen = self.elen.clone();
        c.noff = self.noff.clone();
        c.nadj = self.nadj.clone();
        c.nang = self.nang.clone();
        c.nrad = self.nrad.clone();
        c.de_ctl = self.de_ctl.clone();
        c.nmerge = self.nmerge.clone();
        c.wgrid = self.wgrid.clone();
        c.grid = self.grid.clone();
        c.sig = if self.ed.built_sig.len() == c.ne { core::mem::take(&mut self.ed.built_sig) } else { self.esig.clone() };
        self.ed.city = Some(c);
    }

    /// back to the city's graph (the stop lines set while the game runs on the city's sections are kept). Returns the
    /// crossings and the walking links as working lists
    fn restore(&mut self) -> (Vec<(u32, f32)>, Vec<(u32, u32)>) {
        let c = self.ed.city.take().expect("restore without a copy");
        macro_rules! back {
            ($($f:ident),*) => { $( self.$f.clear(); self.$f.extend_from_slice(&c.$f); )* };
        }
        back!(nx, ny, ea, eb, ep0, epn, ecls, eflags, elf, elb, ehw, esh, esw, ebuilt, enowalk, ekind, px, py, pz, ph, wx, wy, wz, wkind);
        if !self.eroom.is_empty() && c.eroom.len() == c.ne {
            self.eroom.clear();
            self.eroom.extend_from_slice(&c.eroom);
        }
        // (the spots' heights as the copy has them: the host gave them before the first apply; a spot placed or moved
        // has none, and the host gives it one: sim.worker.ts standNew)
        self.nbox.truncate(c.nn);
        self.esig.truncate(c.ne);
        self.esigs.truncate(c.ne);
        for (e, s, at) in self.ed.sig_was.drain(..) {
            if (e as usize) < c.ne {
                self.esig[e as usize] = s;
                self.esigs[e as usize] = at;
            }
        }
        self.grid = c.grid.clone();
        self.lane_ed.clear();
        self.lane_lines.clear();
        self.ban.clear();
        self.walk_band.clear();
        self.nocross.clear();
        let lists = (c.cross.clone(), c.links.clone());
        self.ed.city = Some(c);
        lists
    }

    #[inline]
    fn sig_keep(&mut self, e: usize) {
        if e < self.ed.city.as_ref().map_or(0, |c| c.ne) && !self.ed.sig_was.iter().any(|w| w.0 as usize == e) {
            self.ed.sig_was.push((e as u32, self.esig[e], self.esigs[e]));
        }
    }

    /// a section's points, as a list
    fn pts_of(&self, e: usize) -> Vec<(f32, f32, f32, u8)> {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        (p0..p0 + pn).map(|k| (self.px[k], self.py[k], self.pz[k], self.ph[k])).collect()
    }
    /// a section's points replaced (laid at the end of the points: the old run is left unused until the next apply)
    fn set_pts(&mut self, e: usize, pts: &[(f32, f32, f32, u8)]) {
        self.ed.dirty.push(e as u32);
        self.ed.relaid.push(e as u32);
        self.ep0[e] = self.px.len() as u32;
        self.epn[e] = pts.len().min(u16::MAX as usize) as u16;
        for &(x, y, z, h) in pts.iter().take(u16::MAX as usize) {
            self.px.push(x);
            self.py.push(y);
            self.pz.push(z);
            self.ph.push(h);
        }
    }
    fn poly_len(pts: &[(f32, f32, f32, u8)]) -> f32 {
        pts.windows(2).map(|w| (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1)).sum()
    }
    /// a new section copying `from`'s settings (its signals none)
    fn push_edge_like(&mut self, from: usize, a: u32, b: u32) -> usize {
        let e = self.ea.len();
        self.ea.push(a);
        self.eb.push(b);
        self.ep0.push(0);
        self.epn.push(0);
        self.ecls.push(self.ecls[from]);
        self.eflags.push(self.eflags[from]);
        self.elf.push(self.elf[from]);
        self.elb.push(self.elb[from]);
        self.ehw.push(self.ehw[from]);
        self.esh.push(self.esh[from]);
        self.esw.push(self.esw[from]);
        self.esig.push([NO_SIG; 2]);
        self.esigs.push([0.0; 2]);
        self.ebuilt.push(self.ebuilt[from]);
        self.enowalk.push(self.enowalk[from]);
        self.ekind.push(0);
        if !self.eroom.is_empty() {
            let r = self.eroom.get(from).copied().unwrap_or([255, 255]);
            self.eroom.push(r);
        }
        self.ed.eorigin.push(-2);
        self.ed.dirty.push(e as u32);
        e
    }
    fn push_node(&mut self, x: f32, y: f32) -> u32 {
        self.nx.push(x);
        self.ny.push(y);
        self.nbox.push(NONE);
        (self.nx.len() - 1) as u32
    }

    /// the section nearest (x, y) within `reach` of its centre line, among the city's sections round it and the pieces
    /// the edits split them into: the section, the piece of its line, the point on it
    fn nearest_piece(&self, x: f32, y: f32, reach: f32, pieces: &[Vec<u32>]) -> Option<(usize, usize, f32, f32)> {
        // (the grid holds the city's sections; a split one's pieces are listed under it)
        let g = &self.grid;
        let mut cand: Vec<usize> = Vec::new();
        for j in g.row(y - reach)..=g.row(y + reach) {
            for i in g.col(x - reach)..=g.col(x + reach) {
                for &e in g.cell_items(i, j) {
                    if e as usize >= self.ea.len() {
                        continue;
                    }
                    cand.push(e as usize);
                    if let Some(p) = pieces.get(e as usize) {
                        cand.extend(p.iter().map(|&k| k as usize));
                    }
                }
            }
        }
        cand.sort_unstable();
        cand.dedup();
        let mut best = None;
        let mut bd = reach * reach;
        for e in cand {
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            for k in 0..pn.saturating_sub(1) {
                let (ax, ay, bx, by) = (self.px[p0 + k], self.py[p0 + k], self.px[p0 + k + 1], self.py[p0 + k + 1]);
                let (dx, dy) = (bx - ax, by - ay);
                let t = (((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy).max(1e-6)).clamp(0.0, 1.0);
                let (qx, qy) = (ax + dx * t, ay + dy * t);
                let d = (qx - x).powi(2) + (qy - y).powi(2);
                if d < bd {
                    bd = d;
                    best = Some((e, k, qx, qy));
                }
            }
        }
        best
    }

    /// split section `e` at (x, y) on its piece `k`: `e` keeps the part from its first end, a new section the rest. The
    /// new node between them
    fn split(&mut self, e: usize, k: usize, x: f32, y: f32, cross: &mut [(u32, f32)], pieces: &mut Vec<Vec<u32>>) -> u32 {
        let pts = self.pts_of(e);
        let (a, b) = (pts[k], pts[k + 1]);
        let t = ((x - a.0).hypot(y - a.1) / (b.0 - a.0).hypot(b.1 - a.1).max(1e-4)).clamp(0.0, 1.0);
        let z = if a.2.is_nan() || b.2.is_nan() { f32::NAN } else { a.2 + (b.2 - a.2) * t };
        let mid = (x, y, z, a.3);
        let mut first: Vec<_> = pts[..=k].to_vec();
        first.push(mid);
        let mut rest = vec![mid];
        rest.extend_from_slice(&pts[k + 1..]);
        let (len, u) = (Self::poly_len(&pts), Self::poly_len(&first));
        let n = self.push_node(x, y);
        let old_b = self.eb[e];
        let e2 = self.push_edge_like(e, n, old_b);
        self.eb[e] = n;
        self.set_pts(e, &first);
        self.set_pts(e2, &rest);
        // its stop lines: along (at the far end) to the new piece; back (at the first end) stays unless it stands on
        // the new piece's stretch
        self.sig_keep(e);
        let ([s0, s1], [t0, t1]) = (self.esig[e], self.esigs[e]);
        if s0 != NO_SIG {
            self.esig[e2][0] = s0;
            self.esigs[e2][0] = (t0 - u).max(0.5);
            self.esig[e][0] = NO_SIG;
        }
        if s1 != NO_SIG {
            if t1 <= len - u {
                self.esig[e2][1] = s1;
                self.esigs[e2][1] = t1;
                self.esig[e][1] = NO_SIG;
            } else {
                self.esigs[e][1] = t1 - (len - u);
            }
        }
        for c in cross.iter_mut() {
            if c.0 as usize == e && c.1 > u {
                *c = (e2 as u32, c.1 - u);
            }
        }
        let root = if self.ed.eorigin.get(e).copied() == Some(-1) { e } else { pieces.iter().position(|p| p.contains(&(e as u32))).unwrap_or(e) };
        if pieces.len() <= root {
            pieces.resize(root + 1, Vec::new());
        }
        pieces[root].push(e2 as u32);
        n
    }

    /// Lay the edits over the city's graph (see the head of this file for what `d` holds). Returns per record: the
    /// section, node or spot it found or made, -1 where it found none.
    pub fn edits_apply(&mut self, d: &[f32]) -> Vec<f32> {
        if self.ed.city.is_none() {
            if d.is_empty() {
                return Vec::new();
            }
            self.ed.city = Some(Box::new(self.city_copy()));
            self.keep_derived();
        }
        let tm = Tm::new();
        let (mut cross, mut links) = self.restore();
        tm.at("restore");
        let cne = self.ed.city.as_ref().unwrap().ne;
        self.ed.eorigin = vec![-1; cne];
        self.ed.wgone.clear();
        self.ed.dirty.clear();
        self.ed.relaid.clear();
        let mut out = Vec::new();
        // ---- the records, read once
        let mut recs: Vec<(u32, usize, usize)> = Vec::new();
        let mut o = 0usize;
        while o < d.len() {
            let op = d[o] as u32;
            let start = o;
            let len = match op {
                OP_NODE => 5,
                OP_SPOT => 7,
                OP_LINK => 6,
                OP_TURN => 16,
                OP_LANE => {
                    if o + 9 >= d.len() {
                        break;
                    }
                    10 + 2 * if d[o + 9].is_nan() { 0 } else { d[o + 9].max(0.0) as usize }
                }
                OP_EDGE | OP_ADD => {
                    let fixed = if op == OP_EDGE { EDGE_FIXED } else { ADD_FIXED };
                    if o + fixed >= d.len() {
                        break;
                    }
                    let nc = d[o + fixed];
                    let nc = if nc.is_nan() { 0 } else { nc.max(0.0) as usize };
                    let at = o + fixed + 1 + nc;
                    if at >= d.len() {
                        break;
                    }
                    let np = d[at];
                    let np = if np.is_nan() { 0 } else { np.max(0.0) as usize };
                    at + 1 + 2 * np - o
                }
                _ => break,
            };
            if o + len > d.len() {
                break;
            }
            recs.push((op, start, len));
            o += len;
        }
        out.resize(recs.len(), -1.0);
        // ---- 1. the city's sections changed (found by where they were in the city), before anything joins them
        self.ed.ekey_moved.clear();
        self.ed.ekey_new.clear();
        let mut buf: Vec<u32> = Vec::with_capacity(4096);
        let mut done = vec![false; recs.len()];
        // (the grid as the city's sections run: put back by restore)
        for (ri, &(op, s, _)) in recs.iter().enumerate() {
            if op != OP_EDGE {
                continue;
            }
            let r = &d[s..];
            if let Some((e, flipped)) = self.find_edge(&r[1..7], &mut buf) {
                self.apply_edge(e, flipped, r, &mut cross);
                out[ri] = e as f32;
                done[ri] = true;
            }
        }
        tm.at("pass1");
        // ---- 2. the new sections (their ends join a node, or split a road they end on, as it now runs)
        let mut pieces: Vec<Vec<u32>> = Vec::new();
        let mut n_add = 0i32;
        let adds = recs.iter().any(|r| r.0 == OP_ADD);
        if adds {
            // (the grid as the city's sections now run, for finding the road an end lies on)
            self.patch_grid();
            let mut fresh: Vec<u32> = Vec::new();
            for (ri, &(op, s, _)) in recs.iter().enumerate() {
                if op != OP_ADD {
                    continue;
                }
                let r = &d[s..];
                n_add += 1;
                if let Some(e) = self.add_edge(r, n_add - 1, &mut fresh, &mut buf, &mut cross, &mut pieces) {
                    out[ri] = e as f32;
                }
            }
        }
        tm.at("adds");
        // ---- the keys of the pieces and the new sections: where they are now
        for (root, p) in pieces.iter().enumerate() {
            if p.is_empty() {
                continue;
            }
            for &e in core::iter::once(&(root as u32)).chain(p.iter()) {
                if (e as usize) < cne {
                    let k = Key { k: self.key_now(e as usize), a: self.ea[e as usize], b: self.eb[e as usize] };
                    self.ed.ekey_moved.insert(e, k);
                }
            }
        }
        self.ed.ekey_new = (cne..self.ea.len()).map(|e| Key { k: self.key_now(e), a: self.ea[e], b: self.eb[e] }).collect();
        // ---- 3. the pieces and new sections changed, and the junctions moved (found by their keys)
        let rest = recs.iter().enumerate().any(|(ri, r)| r.0 == OP_NODE || (r.0 == OP_EDGE && !done[ri]));
        let mut moved: HashMap<u32, (f32, f32)> = HashMap::new();
        if rest {
            // (the grid with the new sections and pieces in it, where their keys place them: nothing has moved yet but
            // the city sections' lines; a city section is found by its own key, its city place, near which it starts)
            if adds {
                self.patch_grid();
            }
            for (ri, &(op, s, _)) in recs.iter().enumerate() {
                let r = &d[s..];
                if op == OP_NODE {
                    if let Some(n) = self.find_node(r[1], r[2], &mut buf) {
                        if r[3].is_finite() && r[4].is_finite() {
                            moved.insert(n, (r[3], r[4]));
                            out[ri] = n as f32;
                        }
                    }
                } else if op == OP_EDGE && !done[ri] {
                    if let Some((e, flipped)) = self.find_edge(&r[1..7], &mut buf) {
                        self.apply_edge(e, flipped, r, &mut cross);
                        out[ri] = e as f32;
                    }
                }
            }
        }
        tm.at("pass3");
        // ---- junctions moved: every section there follows
        if !moved.is_empty() {
            for (&n, &(x, y)) in &moved {
                self.nx[n as usize] = x;
                self.ny[n as usize] = y;
            }
            // (the sections at a moved node: those the city had there, and any this apply changed, the new ones among
            // them; not a walk over every section)
            let c = self.ed.city.as_ref().unwrap();
            let mut at: Vec<u32> = self.ed.dirty.clone();
            for &n in moved.keys() {
                let n = n as usize;
                if n < c.nn {
                    at.extend(c.nadj[c.noff[n] as usize..c.noff[n + 1] as usize].iter().map(|de| de >> 1));
                }
            }
            at.sort_unstable();
            at.dedup();
            for e in at {
                let e = e as usize;
                let (a, b) = (self.ea[e], self.eb[e]);
                let (ma, mb) = (moved.get(&a), moved.get(&b));
                if ma.is_none() && mb.is_none() {
                    continue;
                }
                let mut line = self.pts_of(e);
                let l = line.len() - 1;
                if let Some(&(x, y)) = ma {
                    line[0].0 = x;
                    line[0].1 = y;
                }
                if let Some(&(x, y)) = mb {
                    line[l].0 = x;
                    line[l].1 = y;
                }
                self.set_pts(e, &line);
            }
        }
        // ---- walking spots and their links
        self.ed.spots = recs.iter().any(|r| r.0 == OP_SPOT);
        // (a spot is found where the city had it: through the city's grid of them, kept in the copy)
        let city = self.ed.city.take().unwrap();
        for (ri, &(op, s, _)) in recs.iter().enumerate() {
            if op != OP_SPOT {
                continue;
            }
            let r = &d[s..];
            let k = if r[1].is_nan() {
                self.wx.push(r[3]);
                self.wy.push(r[4]);
                self.wz.push(f32::NAN);
                self.wkind.push(if r[5].is_nan() { 2 } else { r[5].clamp(0.0, 4.0) as u8 });
                Some((self.wx.len() - 1) as u32)
            } else {
                Self::spot_near(&city.wgrid, &city.wx, &city.wy, r[1], r[2])
            };
            let Some(k) = k else { continue };
            out[ri] = k as f32;
            let ku = k as usize;
            if r[6] > 0.5 {
                self.ed.wgone.push(k);
                links.retain(|l| l.0 != k && l.1 != k);
                continue;
            }
            if r[3].is_finite() && r[4].is_finite() && (self.wx[ku] != r[3] || self.wy[ku] != r[4]) {
                self.wx[ku] = r[3];
                self.wy[ku] = r[4];
                self.wz[ku] = f32::NAN;
            }
            if !r[5].is_nan() {
                self.wkind[ku] = r[5].clamp(0.0, 4.0) as u8;
            }
        }
        self.ed.city = Some(city);
        let now = if recs.iter().any(|r| r.0 == OP_LINK) { crate::graph::Grid::of_points(&self.wx, &self.wy, crate::graph::SCELL) } else { Default::default() };
        for (ri, &(op, s, _)) in recs.iter().enumerate() {
            if op != OP_LINK {
                continue;
            }
            let r = &d[s..];
            let (Some(a), Some(b)) = (Self::spot_near(&now, &self.wx, &self.wy, r[1], r[2]), Self::spot_near(&now, &self.wx, &self.wy, r[3], r[4])) else { continue };
            if a == b || self.ed.wgone.contains(&a) || self.ed.wgone.contains(&b) {
                continue;
            }
            let l = (a.min(b), a.max(b));
            links.retain(|&q| q != l);
            if r[5] <= 0.5 {
                links.push(l);
            }
            out[ri] = 1.0;
        }
        tm.at("spots");
        self.finish(&cross, &links);
        tm.at("finish");
        self.lanes_turns(d, &recs, &mut out, &mut buf);
        tm.at("lanes+turns");
        out
    }

    /// The edited sides' bands and where nobody crosses (an OP_EDGE or OP_ADD record's fields from `at`) for section `e`
    fn bands_of(&mut self, e: usize, r: &[f32], at: usize) {
        let b = [[r[at], r[at + 1]], [r[at + 2], r[at + 3]]];
        if b.iter().flatten().any(|v| v.is_finite()) {
            self.walk_band.retain(|q| q.0 as usize != e);
            self.walk_band.push((e as u32, b));
        }
        if r[at + 4].is_finite() {
            self.nocross.retain(|q| q.0 as usize != e);
            let bits = r[at + 4].clamp(0.0, 7.0) as u8;
            if bits != 0 {
                self.nocross.push((e as u32, bits));
            }
        }
    }

    /// The lanes' lines and the turns not allowed (OP_LANE, OP_TURN), once the sections are where the edits put them
    /// and their lengths made (finish): a lane's points as distances along its section and from its centre line
    fn lanes_turns(&mut self, d: &[f32], recs: &[(u32, usize, usize)], out: &mut [f32], buf: &mut Vec<u32>) {
        self.walk_band.sort_by_key(|q| q.0);
        self.nocross.sort_by_key(|q| q.0);
        let mut lines: Vec<crate::graph::LaneLine> = Vec::new();
        let mut ban: Vec<u64> = Vec::new();
        for (ri, &(op, s, _)) in recs.iter().enumerate() {
            let r = &d[s..];
            if op == OP_LANE {
                let Some((e, _)) = self.find_edge(&r[1..7], buf) else { continue };
                let (dd, lane) = ((r[7] > 0.5) as u8, r[8].max(0.0) as u8);
                if lane >= self.lanes(e as u32 * 2 + dd as u32) {
                    continue;
                }
                let n = if r[9].is_nan() { 0 } else { r[9] as usize };
                let mut pts: Vec<(f32, f32)> = (0..n)
                    .filter(|k| r[10 + 2 * k].is_finite() && r[11 + 2 * k].is_finite())
                    .map(|k| self.u_q(e, r[10 + 2 * k], r[11 + 2 * k]))
                    .collect();
                if pts.is_empty() {
                    continue;
                }
                pts.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(core::cmp::Ordering::Equal));
                lines.push(crate::graph::LaneLine { e: e as u32, dd, lane, pts });
                out[ri] = e as f32;
            } else if op == OP_TURN {
                if r[15] <= 0.5 {
                    continue;
                }
                let (Some((ea, _)), Some((eb, _))) = (self.find_edge(&r[1..7], buf), self.find_edge(&r[8..14], buf)) else { continue };
                let de = ea as u32 * 2 + (r[7] > 0.5) as u32;
                let o = eb as u32 * 2 + (r[14] > 0.5) as u32;
                // (only a turn through the junction both meet at)
                if self.end_node(de) != self.end_node(o ^ 1) {
                    continue;
                }
                ban.push(((de as u64) << 32) | o as u64);
                out[ri] = ea as f32;
            }
        }
        ban.sort_unstable();
        ban.dedup();
        self.ban = ban;
        lines.sort_by_key(|l| (l.e, l.dd, l.lane));
        lines.dedup_by_key(|l| (l.e, l.dd, l.lane));
        self.lane_ed.clear();
        if !lines.is_empty() {
            self.lane_ed.resize(self.ea.len(), NONE);
            for (k, l) in lines.iter().enumerate().rev() {
                self.lane_ed[l.e as usize] = k as u32;
            }
        }
        self.lane_lines = lines;
    }

    /// where (x, y) is from section `e`: metres along it from its first end to the nearest point of its line (as `at`
    /// rounds its corners), and metres left of its way there
    fn u_q(&self, e: usize, x: f32, y: f32) -> (f32, f32) {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        // (nearest piece of its points' line, then along the rounded line round it)
        let (mut u0, mut bd) = (0.0f32, f32::MAX);
        for k in p0..p0 + pn - 1 {
            let (ax, ay, bx, by) = (self.px[k], self.py[k], self.px[k + 1], self.py[k + 1]);
            let (ex, ey) = (bx - ax, by - ay);
            let l2 = (ex * ex + ey * ey).max(1e-6);
            let t = (((x - ax) * ex + (y - ay) * ey) / l2).clamp(0.0, 1.0);
            let d = (ax + ex * t - x).powi(2) + (ay + ey * t - y).powi(2);
            if d < bd {
                bd = d;
                u0 = self.pcum[k] + t * l2.sqrt();
            }
        }
        let len = self.elen[e];
        let (mut best, mut bd) = (u0, f32::MAX);
        let mut u = (u0 - 4.0).max(0.0);
        while u <= (u0 + 4.0).min(len) {
            let a = self.at(e, u);
            let d = (a.x - x).powi(2) + (a.y - y).powi(2);
            if d < bd {
                bd = d;
                best = u;
            }
            u += 0.1;
        }
        let a = self.at(e, best);
        (best, a.tx * (y - a.y) - a.ty * (x - a.x))
    }

    /// a section's key (see `Key`)
    pub(crate) fn key_of(&self, e: usize) -> Key {
        let Some(c) = &self.ed.city else { return Key { k: self.key_now(e), a: self.ea[e], b: self.eb[e] } };
        if e >= c.ne {
            return self.ed.ekey_new.get(e - c.ne).copied().unwrap_or_default();
        }
        if let Some(k) = self.ed.ekey_moved.get(&(e as u32)) {
            return *k;
        }
        let (p0, pn) = (c.ep0[e] as usize, c.epn[e] as usize);
        let (a, b) = (c.ea[e] as usize, c.eb[e] as usize);
        let m = p0 + pn / 2;
        let (mx, my) = if pn == 2 { ((c.px[p0] + c.px[p0 + 1]) * 0.5, (c.py[p0] + c.py[p0 + 1]) * 0.5) } else { (c.px[m], c.py[m]) };
        Key { k: [c.nx[a], c.ny[a], c.nx[b], c.ny[b], mx, my], a: a as u32, b: b as u32 }
    }

    /// the sections in the grid cells within `reach` of (x, y)
    fn grid_near(&self, x: f32, y: f32, reach: f32, out: &mut Vec<u32>) {
        out.clear();
        let g = &self.grid;
        if g.start.is_empty() {
            return;
        }
        for j in g.row(y - reach)..=g.row(y + reach) {
            for i in g.col(x - reach)..=g.col(x + reach) {
                for &e in g.cell_items(i, j) {
                    if (e as usize) < self.ea.len() {
                        out.push(e);
                    }
                }
            }
        }
    }

    /// the section a key names: its ends within KEY_REACH of the key's, either way round, and of those the one whose
    /// middle is nearest the key's; whether the key names its ends the other way round. Through the grid (it must hold
    /// the sections as their keys place them)
    fn find_edge(&self, k: &[f32], buf: &mut Vec<u32>) -> Option<(usize, bool)> {
        self.grid_near(k[0], k[1], KEY_REACH, buf);
        let r2 = KEY_REACH * KEY_REACH;
        let d2 = |x: f32, y: f32, u: f32, v: f32| (x - u).powi(2) + (y - v).powi(2);
        let mut best = None;
        let mut bd = f32::MAX;
        for &e in buf.iter() {
            let q = self.key_of(e as usize).k;
            let fwd = d2(q[0], q[1], k[0], k[1]) < r2 && d2(q[2], q[3], k[2], k[3]) < r2;
            let back = d2(q[2], q[3], k[0], k[1]) < r2 && d2(q[0], q[1], k[2], k[3]) < r2;
            if !fwd && !back {
                continue;
            }
            let dm = d2(q[4], q[5], k[4], k[5]);
            if dm < bd {
                bd = dm;
                best = Some((e as usize, !fwd));
            }
        }
        best
    }

    /// the node a key's end names: a section's end within KEY_REACH of (x, y) as the keys place them
    fn find_node(&self, x: f32, y: f32, buf: &mut Vec<u32>) -> Option<u32> {
        self.grid_near(x, y, KEY_REACH, buf);
        let r2 = KEY_REACH * KEY_REACH;
        let mut best = None;
        let mut bd = r2;
        for &e in buf.iter() {
            let q = self.key_of(e as usize);
            for (px, py, n) in [(q.k[0], q.k[1], q.a), (q.k[2], q.k[3], q.b)] {
                let d = (px - x).powi(2) + (py - y).powi(2);
                if d < bd {
                    bd = d;
                    best = Some(n);
                }
            }
        }
        best
    }

    /// a node where things now stand within `reach` of (x, y): the ends of the sections round it, and the nodes made
    /// since the grid was (`fresh`)
    fn node_near(&self, x: f32, y: f32, reach: f32, fresh: &[u32], buf: &mut Vec<u32>) -> Option<u32> {
        self.grid_near(x, y, reach, buf);
        let mut best = None;
        let mut bd = reach * reach;
        let mut try_n = |n: u32| {
            let d = (self.nx[n as usize] - x).powi(2) + (self.ny[n as usize] - y).powi(2);
            if d < bd {
                bd = d;
                best = Some(n);
            }
        };
        for &e in buf.iter() {
            try_n(self.ea[e as usize]);
            try_n(self.eb[e as usize]);
        }
        for &n in fresh {
            try_n(n);
        }
        best
    }

    /// the walking spot within SPOT_REACH of (x, y), through a grid of the spots as they stand
    fn spot_near(g: &crate::graph::Grid, wx: &[f32], wy: &[f32], x: f32, y: f32) -> Option<u32> {
        let mut best = None;
        let mut bd = SPOT_REACH * SPOT_REACH;
        if wx.is_empty() || g.start.is_empty() {
            return None;
        }
        for j in g.row(y - SPOT_REACH)..=g.row(y + SPOT_REACH) {
            for i in g.col(x - SPOT_REACH)..=g.col(x + SPOT_REACH) {
                for &k in g.cell_items(i, j) {
                    let d = (wx[k as usize] - x).powi(2) + (wy[k as usize] - y).powi(2);
                    if d < bd {
                        bd = d;
                        best = Some(k);
                    }
                }
            }
        }
        best
    }

    /// a section's key as it now runs: its two ends and its middle point
    fn key_now(&self, e: usize) -> [f32; 6] {
        let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
        let (a, b) = (self.ea[e] as usize, self.eb[e] as usize);
        let m = p0 + pn / 2;
        let (mx, my) = if pn == 2 { ((self.px[p0] + self.px[p0 + 1]) * 0.5, (self.py[p0] + self.py[p0 + 1]) * 0.5) } else { (self.px[m], self.py[m]) };
        [self.nx[a], self.ny[a], self.nx[b], self.ny[b], mx, my]
    }
    /// a new section laid (an OP_ADD record `r`): its ends joined. The section, or None where it has no length
    fn add_edge(&mut self, r: &[f32], k_add: i32, fresh: &mut Vec<u32>, buf: &mut Vec<u32>, cross: &mut Vec<(u32, f32)>, pieces: &mut Vec<Vec<u32>>) -> Option<usize> {
        let nc = (r[ADD_FIXED].max(0.0)) as usize;
        let np = r[ADD_FIXED + 1 + nc].max(0.0) as usize;
        let pts: Vec<(f32, f32)> = (0..np).map(|k| (r[ADD_FIXED + 2 + nc + 2 * k], r[ADD_FIXED + 3 + nc + 2 * k])).collect();
        if pts.len() < 2 || pts.iter().any(|p| !p.0.is_finite() || !p.1.is_finite()) {
            return None;
        }
        let mut ends = [0u32; 2];
        for (j, &(x, y)) in [pts[0], pts[pts.len() - 1]].iter().enumerate() {
            ends[j] = if let Some(n) = self.node_near(x, y, JOIN_NODE, fresh, buf) {
                n
            } else {
                let n = if let Some((e, k, qx, qy)) = self.nearest_piece(x, y, JOIN_ROAD, pieces) {
                    self.split(e, k, qx, qy, cross, pieces)
                } else {
                    self.push_node(x, y)
                };
                fresh.push(n);
                n
            };
        }
        if ends[0] == ends[1] {
            return None;
        }
        let e = self.ea.len();
        self.push_edge_like(0, ends[0], ends[1]);
        self.ed.eorigin[e] = k_add;
        let mut line: Vec<(f32, f32, f32, u8)> = Vec::with_capacity(pts.len());
        line.push((self.nx[ends[0] as usize], self.ny[ends[0] as usize], f32::NAN, 0));
        for &(x, y) in &pts[1..pts.len() - 1] {
            line.push((x, y, f32::NAN, 0));
        }
        line.push((self.nx[ends[1] as usize], self.ny[ends[1] as usize], f32::NAN, 0));
        self.set_pts(e, &line);
        let v = |k: usize, dflt: f32| if r[k].is_nan() { dflt } else { r[k] };
        self.elf[e] = v(1, 1.0).clamp(0.0, 8.0) as u8;
        self.elb[e] = v(2, 1.0).clamp(0.0, 8.0) as u8;
        self.ecls[e] = v(3, 11.0).clamp(0.0, 13.0) as u8;
        self.ehw[e] = v(4, 3.0).clamp(0.5, 25.0);
        self.esh[e] = 0.0;
        self.esw[e] = [v(5, 0.0).clamp(0.0, 25.0), v(6, 0.0).clamp(0.0, 25.0)];
        self.eflags[e] = F_PAVED_ADD | if self.elb[e] == 0 && self.elf[e] > 0 { F_ONEWAY } else { 0 };
        self.enowalk[e] = (v(7, 0.0) > 0.5) as u8 | (((v(8, 0.0) > 0.5) as u8) << 1);
        self.ebuilt[e] = 64;
        if !self.eroom.is_empty() {
            self.eroom[e] = [255, 255];
        }
        self.bands_of(e, r, 9);
        for k in 0..nc {
            if r[ADD_FIXED + 1 + k].is_finite() {
                cross.push((e as u32, r[ADD_FIXED + 1 + k].max(0.0)));
            }
        }
        Some(e)
    }

    /// a section changed as an OP_EDGE record `r` says (`flipped`: its key names its ends the other way round)
    fn apply_edge(&mut self, e: usize, flipped: bool, r: &[f32], cross: &mut Vec<(u32, f32)>) {
        self.ed.dirty.push(e as u32);
        if (r[7] > 0.5) != flipped {
            self.turn_round(e, cross);
        }
        if !keep(r[8]) {
            self.elf[e] = r[8].clamp(0.0, 8.0) as u8;
        }
        if !keep(r[9]) {
            self.elb[e] = r[9].clamp(0.0, 8.0) as u8;
        }
        if !keep(r[10]) {
            self.ecls[e] = r[10].clamp(0.0, 13.0) as u8;
        }
        if !keep(r[11]) {
            self.ehw[e] = r[11].clamp(0.5, 25.0);
            self.esh[e] = self.esh[e].min(self.ehw[e]);
        }
        if !keep(r[12]) {
            self.esw[e][0] = r[12].clamp(0.0, 25.0);
        }
        if !keep(r[13]) {
            self.esw[e][1] = r[13].clamp(0.0, 25.0);
        }
        if !keep(r[14]) {
            self.enowalk[e] = (self.enowalk[e] & !1) | (r[14] > 0.5) as u8;
        }
        if !keep(r[15]) {
            self.enowalk[e] = (self.enowalk[e] & !2) | (((r[15] > 0.5) as u8) << 1);
        }
        if r[16] > 0.5 {
            // taken out: nobody drives or walks it
            self.elf[e] = 0;
            self.elb[e] = 0;
            self.enowalk[e] |= 3;
        }
        if self.elb[e] == 0 && self.elf[e] > 0 {
            self.eflags[e] |= F_ONEWAY;
        } else {
            self.eflags[e] &= !F_ONEWAY;
        }
        for dd in 0..2 {
            let v = r[17 + dd];
            if !keep(v) && self.esig[e][dd] != NO_SIG {
                self.sig_keep(e);
                self.esigs[e][dd] = v.max(0.5);
            }
        }
        self.bands_of(e, r, 19);
        let nc = r[EDGE_FIXED];
        let mut at = EDGE_FIXED + 1;
        if !nc.is_nan() {
            let nc = nc.max(0.0) as usize;
            cross.retain(|c| c.0 as usize != e);
            for &s in &r[at..at + nc] {
                if s.is_finite() {
                    cross.push((e as u32, s.max(0.0)));
                }
            }
            at += nc;
        }
        let np = r[at];
        if !np.is_nan() {
            let np = np.max(0.0) as usize;
            let deck = self.eflags[e] & F_DECK != 0;
            let old = self.pts_of(e);
            let (a, b) = (self.ea[e] as usize, self.eb[e] as usize);
            let mut line = Vec::with_capacity(np + 2);
            line.push(old[0]);
            for k in 0..np {
                let (x, y) = (r[at + 1 + 2 * k], r[at + 2 + 2 * k]);
                if !x.is_finite() || !y.is_finite() {
                    continue;
                }
                // (a deck's point takes the height of the deck's nearest point as it was)
                let near = old.iter().min_by(|p, q| ((p.0 - x).hypot(p.1 - y)).partial_cmp(&(q.0 - x).hypot(q.1 - y)).unwrap()).unwrap();
                line.push((x, y, if deck { near.2 } else { f32::NAN }, near.3));
            }
            line.push(old[old.len() - 1]);
            line[0].0 = self.nx[a];
            line[0].1 = self.ny[a];
            let l = line.len() - 1;
            line[l].0 = self.nx[b];
            line[l].1 = self.ny[b];
            self.set_pts(e, &line);
        }
    }

    /// a section turned round: it runs from its last end to its first, everything that has a side or a way with it
    fn turn_round(&mut self, e: usize, cross: &mut [(u32, f32)]) {
        let mut line = self.pts_of(e);
        let len = Self::poly_len(&line);
        line.reverse();
        self.set_pts(e, &line);
        let (a, b) = (self.ea[e], self.eb[e]);
        self.ea[e] = b;
        self.eb[e] = a;
        let (lf, lb) = (self.elf[e], self.elb[e]);
        self.elf[e] = lb;
        self.elb[e] = lf;
        self.esw[e] = [self.esw[e][1], self.esw[e][0]];
        let w = self.enowalk[e];
        self.enowalk[e] = (w & 0xF0) | ((w & 1) << 1) | ((w & 2) >> 1) | ((w & 4) << 1) | ((w & 8) >> 1);
        let f = self.eflags[e];
        self.eflags[e] = (f & !(F_KERB_L | F_KERB_R)) | if f & F_KERB_L != 0 { F_KERB_R } else { 0 } | if f & F_KERB_R != 0 { F_KERB_L } else { 0 };
        if !self.eroom.is_empty() && e < self.eroom.len() {
            self.eroom[e] = [self.eroom[e][1], self.eroom[e][0]];
        }
        self.sig_keep(e);
        self.esig[e] = [self.esig[e][1], self.esig[e][0]];
        self.esigs[e] = [self.esigs[e][1], self.esigs[e][0]];
        for c in cross.iter_mut() {
            if c.0 as usize == e {
                c.1 = (len - c.1).max(0.0);
            }
        }
    }

    /// the derived tables made again from what the edits left: crossings by section, walking links by spot, heights
    /// and squeezes asked for afresh, the lengths, junctions and grids (build)
    fn finish(&mut self, cross: &[(u32, f32)], links: &[(u32, u32)]) {
        let (ne, nw) = (self.ea.len(), self.wx.len());
        let mut cr: Vec<(u32, f32)> = cross.iter().copied().filter(|c| (c.0 as usize) < ne).collect();
        cr.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.partial_cmp(&b.1).unwrap_or(core::cmp::Ordering::Equal)));
        self.ecross = vec![NONE; ne];
        self.ecrossn = vec![0; ne];
        self.cross_s.clear();
        for (k, &(e, s)) in cr.iter().enumerate() {
            let e = e as usize;
            if self.ecross[e] == NONE {
                self.ecross[e] = k as u32;
            }
            self.ecrossn[e] = self.ecrossn[e].saturating_add(1);
            self.cross_s.push(s);
        }
        self.woff = vec![0; nw + 1];
        for &(a, b) in links {
            if (a as usize) < nw && (b as usize) < nw {
                self.woff[a as usize + 1] += 1;
                self.woff[b as usize + 1] += 1;
            }
        }
        for k in 0..nw {
            self.woff[k + 1] += self.woff[k];
        }
        self.wadj = vec![0; self.woff[nw] as usize];
        let mut fill = self.woff[..nw].to_vec();
        for &(a, b) in links {
            if (a as usize) < nw && (b as usize) < nw {
                self.wadj[fill[a as usize] as usize] = b;
                fill[a as usize] += 1;
                self.wadj[fill[b as usize] as usize] = a;
                fill[b as usize] += 1;
            }
        }
        // (every road asks for its heights and its squeeze again as it is next used)
        self.eprof = vec![NONE; ne];
        self.need.clear();
        self.prof_used = 0;
        self.esq = vec![NONE; ne];
        self.sq.clear();
        self.ebb.clear();
        // (the sections through a level crossing, as they now are)
        self.mark_fine();
        if self.nbox.len() < self.nx.len() {
            self.nbox.resize(self.nx.len(), NONE);
        }
        self.rebuild();
    }

    /// the grid of the sections as they now run: the city's, with the sections this apply laid again moved to where
    /// they lie now
    fn patch_grid(&mut self) {
        let c = self.ed.city.take().expect("no copy");
        let mut is = vec![false; self.ea.len()];
        for &e in &self.ed.relaid {
            is[e as usize] = true;
        }
        let g = self.grid_over(&c.grid, &self.ed.relaid, &is);
        self.grid = g;
        self.ed.city = Some(c);
    }

    /// What `Graph::build` derives, made from the city's (kept in the copy) by redoing only what this apply changed:
    /// the lengths of the sections it changed, and the junctions at their ends now and in the city (their roads in
    /// order, radius, who gives way, merges); the grid of the sections with the ones laid again moved; the spots' grid
    /// made again only where spots changed. Also a city section whose stop line has come or gone since the copy was
    /// made (lights placed or taken out in the editor) has its junctions redone. What no edit touches (stalls, birds,
    /// parking) is left as it is.
    fn rebuild(&mut self) {
        let tm = Tm::new();
        let c = self.ed.city.take().expect("rebuild without a copy");
        let (ne, nn) = (self.ea.len(), self.nx.len());
        let mut is = vec![false; ne];
        let mut dirty: Vec<u32> = Vec::with_capacity(self.ed.dirty.len());
        for &e in &self.ed.dirty {
            if !is[e as usize] {
                is[e as usize] = true;
                dirty.push(e);
            }
        }
        let lit = |s: [u16; 2]| [s[0] != NO_SIG, s[1] != NO_SIG];
        for e in 0..c.ne.min(c.sig.len()) {
            if !is[e] && lit(self.esig[e]) != lit(c.sig[e]) {
                is[e] = true;
                dirty.push(e as u32);
            }
        }
        // lengths
        self.pcum.clear();
        self.pcum.extend_from_slice(&c.pcum);
        self.pcum.resize(self.px.len(), 0.0);
        self.elen.clear();
        self.elen.extend_from_slice(&c.elen);
        self.elen.resize(ne, 0.01);
        for &e in &dirty {
            self.edge_len(e as usize);
        }
        tm.at("r.lengths");
        // the junctions to redo: both ends of each such section, where it ends now and where it ended in the city
        let mut tn: Vec<u32> = Vec::with_capacity(dirty.len() * 4);
        for &e in &dirty {
            let e = e as usize;
            tn.push(self.ea[e]);
            tn.push(self.eb[e]);
            if e < c.ne {
                tn.push(c.ea[e]);
                tn.push(c.eb[e]);
            }
        }
        tn.sort_unstable();
        tn.dedup();
        let slot = |n: u32| tn.binary_search(&n).unwrap();
        // each one's roads: the city's there that no edit changed, and the changed ones that end there now (in the
        // order a full build fills them: by directed section)
        let mut lists: Vec<Vec<u32>> = vec![Vec::new(); tn.len()];
        for (i, &n) in tn.iter().enumerate() {
            let n = n as usize;
            if n < c.nn {
                lists[i].extend(c.nadj[c.noff[n] as usize..c.noff[n + 1] as usize].iter().filter(|&&de| !is[(de >> 1) as usize]));
            }
        }
        for &e in &dirty {
            let e = e as usize;
            lists[slot(self.ea[e])].push(e as u32 * 2);
            lists[slot(self.eb[e])].push(e as u32 * 2 + 1);
        }
        for l in lists.iter_mut() {
            l.sort_unstable();
        }
        // the adjacency: the city's runs between these junctions copied whole, theirs laid in afresh
        self.noff.clear();
        self.nadj.clear();
        self.nang.clear();
        self.noff.reserve(nn + 1);
        self.nadj.reserve(ne * 2);
        self.nang.reserve(ne * 2);
        let mut n = 0usize;
        for i in 0..=tn.len() {
            let t = if i < tn.len() { tn[i] as usize } else { nn };
            let hi = t.min(c.nn).max(n);
            if n < hi {
                let (a, b) = (c.noff[n] as usize, c.noff[hi] as usize);
                let base = self.nadj.len() as u32;
                for k in n..hi {
                    self.noff.push(c.noff[k] - a as u32 + base);
                }
                self.nadj.extend_from_slice(&c.nadj[a..b]);
                self.nang.extend_from_slice(&c.nang[a..b]);
            }
            for _ in hi..t {
                self.noff.push(self.nadj.len() as u32); // a new node with no roads
            }
            if i == tn.len() {
                break;
            }
            self.noff.push(self.nadj.len() as u32);
            self.nadj.extend_from_slice(&lists[i]);
            self.nang.resize(self.nadj.len(), 0.0);
            n = t + 1;
        }
        self.noff.push(self.nadj.len() as u32);
        tm.at("r.adjacency");
        self.nrad.clear();
        self.nrad.extend_from_slice(&c.nrad);
        self.nrad.resize(nn, 3.0);
        self.de_ctl.clear();
        self.de_ctl.extend_from_slice(&c.de_ctl);
        self.de_ctl.resize(ne * 2, 0);
        self.nmerge.clear();
        self.nmerge.extend_from_slice(&c.nmerge);
        self.nmerge.resize(nn, false);
        for &n in &tn {
            let n = n as usize;
            for k in self.noff[n] as usize..self.noff[n + 1] as usize {
                let de = self.nadj[k];
                let a = self.at_de(de, 0.0);
                self.nang[k] = a.ty.atan2(a.tx);
                self.de_ctl[(de ^ 1) as usize] = 0;
            }
            self.nmerge[n] = false;
            self.node_build(n);
        }
        tm.at("r.nodes");
        if !self.ed.relaid.is_empty() {
            let mut moved = vec![false; ne];
            for &e in &self.ed.relaid {
                moved[e as usize] = true;
            }
            self.grid = self.grid_over(&c.grid, &self.ed.relaid, &moved);
        }
        tm.at("r.grid");
        self.wgrid = if self.ed.spots { crate::graph::Grid::of_points(&self.wx, &self.wy, crate::graph::SCELL) } else { c.wgrid.clone() };
        self.stops_build();
        tm.at("r.stops+wgrid");
        self.ed.city = Some(c);
        #[cfg(not(target_arch = "wasm32"))]
        if std::env::var("PATHVERIFY").is_ok() {
            self.verify_rebuild();
        }
    }

    /// (pathcheck, PATHVERIFY=1) the tables `rebuild` made against a full build's: any difference printed
    #[cfg(not(target_arch = "wasm32"))]
    fn verify_rebuild(&mut self) {
        let (ne, nn) = (self.ea.len(), self.nx.len());
        let inc = (self.pcum.clone(), self.elen.clone(), self.noff.clone(), self.nadj.clone(), self.nang.clone(), self.nrad.clone(), self.de_ctl.clone(), self.nmerge.clone());
        let (g, wg) = (self.grid.clone(), self.wgrid.clone());
        let (es, en, su) = (self.estop.clone(), self.estopn.clone(), self.stop_u.clone());
        self.build();
        let mut bad = 0usize;
        let mut say = |what: &str, i: usize| {
            if bad < 12 {
                println!("    VERIFY: {what} differs at {i}");
            }
            bad += 1;
        };
        for e in 0..ne {
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            if (self.elen[e] - inc.1[e]).abs() > 1e-4 || (p0..p0 + pn).any(|k| (self.pcum[k] - inc.0[k]).abs() > 1e-4) {
                say("length", e);
            }
        }
        if self.noff != inc.2 {
            say("noff", 0);
        }
        for n in 0..nn {
            let (a, b) = (self.noff[n] as usize, self.noff[n + 1] as usize);
            if a >= inc.3.len() || b > inc.3.len() {
                continue;
            }
            if self.nadj[a..b] != inc.3[a..b] || (a..b).any(|k| (self.nang[k] - inc.4[k]).abs() > 1e-5) {
                say("node roads", n);
            }
            if self.nrad[n] != inc.5[n] || self.nmerge[n] != inc.7[n] {
                say("node radius/merge", n);
            }
        }
        for de in 0..ne * 2 {
            if self.de_ctl[de] != inc.6[de] {
                say("give way", de);
            }
        }
        for (name, full, mine) in [("grid", &self.grid, &g), ("spots' grid", &self.wgrid, &wg)] {
            if full.w != mine.w || full.h != mine.h {
                say(name, usize::MAX);
                continue;
            }
            for cidx in 0..full.w * full.h {
                let mut x: Vec<u32> = full.items[full.start[cidx] as usize..full.start[cidx + 1] as usize].to_vec();
                let mut y: Vec<u32> = mine.items[mine.start[cidx] as usize..mine.start[cidx + 1] as usize].to_vec();
                x.sort_unstable();
                y.sort_unstable();
                if x != y {
                    say(name, cidx);
                    break;
                }
            }
        }
        if self.estop != es || self.estopn != en || self.stop_u != su {
            say("stops", 0);
        }
        println!("    VERIFY: {} differences", bad);
    }

    /// The sections round (x, y) within `r` m, for the editor to draw and pick. Per section: section, its first and
    /// last node, flags, standing, lanes along, back, half width, shoulder, sidewalk left, right, nobody-walks bits,
    /// stop line along (approach or -1, metres along), back (the same), the key (6), where it comes from (-1 the city,
    /// k the k-th new one, -2 a piece of a split road), length, the crossings (count, metres along), the points
    /// (count, x, y, deck height or NaN). Then the walking spots (count; per spot: spot, x, y, kind, links (count,
    /// spots)) and the nodes the sections end at with how many roads meet there and the junction's radius, where walkers
    /// turn its corners (count; node, x, y, key x, key y, roads, radius).
    pub fn paths_near(&self, x: f32, y: f32, r: f32, max_edges: usize) -> Vec<f32> {
        let g = &self.grid;
        let mut es: Vec<u32> = Vec::new();
        for j in g.row(y - r)..=g.row(y + r) {
            for i in g.col(x - r)..=g.col(x + r) {
                es.extend_from_slice(g.cell_items(i, j));
            }
        }
        es.sort_unstable();
        es.dedup();
        // (nearest first: what is cut off by the cap is the far edge of the circle)
        let near = |e: u32| -> f32 {
            let (p0, pn) = (self.ep0[e as usize] as usize, self.epn[e as usize] as usize);
            (p0..p0 + pn).map(|k| (self.px[k] - x).powi(2) + (self.py[k] - y).powi(2)).fold(f32::MAX, f32::min)
        };
        let mut keyed: Vec<(f32, u32)> = es.into_iter().map(|e| (near(e), e)).filter(|q| q.0 <= r * r).collect();
        keyed.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(core::cmp::Ordering::Equal));
        keyed.truncate(max_edges);
        let mut out = vec![keyed.len() as f32];
        let mut nodes: Vec<u32> = Vec::new();
        for &(_, e) in &keyed {
            let e = e as usize;
            let (p0, pn) = (self.ep0[e] as usize, self.epn[e] as usize);
            let sig = |dd: usize| if self.esig[e][dd] == NO_SIG { -1.0 } else { self.esig[e][dd] as f32 };
            out.extend_from_slice(&[
                e as f32, self.ea[e] as f32, self.eb[e] as f32, self.eflags[e] as f32, self.ecls[e] as f32,
                self.elf[e] as f32, self.elb[e] as f32, self.ehw[e], self.esh[e], self.esw[e][0], self.esw[e][1],
                self.enowalk[e] as f32, sig(0), self.esigs[e][0], sig(1), self.esigs[e][1],
            ]);
            out.extend_from_slice(&self.key_of(e).k);
            out.push(self.ed.eorigin.get(e).copied().unwrap_or(-1) as f32);
            out.push(self.elen[e]);
            let nc = if self.ecross[e] == NONE { 0 } else { self.ecrossn[e] as usize };
            out.push(nc as f32);
            if nc > 0 {
                let c0 = self.ecross[e] as usize;
                out.extend_from_slice(&self.cross_s[c0..c0 + nc]);
            }
            out.push(pn as f32);
            for k in p0..p0 + pn {
                out.extend_from_slice(&[self.px[k], self.py[k], self.pz[k]]);
            }
            nodes.push(self.ea[e]);
            nodes.push(self.eb[e]);
        }
        // the walking spots
        let wg = &self.wgrid;
        let mark = out.len();
        out.push(0.0);
        let mut nsp = 0;
        if !self.wx.is_empty() {
            for j in wg.row(y - r)..=wg.row(y + r) {
                for i in wg.col(x - r)..=wg.col(x + r) {
                    for &k in wg.cell_items(i, j) {
                        let ku = k as usize;
                        if (self.wx[ku] - x).powi(2) + (self.wy[ku] - y).powi(2) > r * r || self.ed.wgone.contains(&k) {
                            continue;
                        }
                        let (l0, l1) = (self.woff[ku] as usize, self.woff[ku + 1] as usize);
                        out.extend_from_slice(&[k as f32, self.wx[ku], self.wy[ku], self.wkind[ku] as f32, (l1 - l0) as f32]);
                        for q in l0..l1 {
                            out.push(self.wadj[q] as f32);
                        }
                        nsp += 1;
                    }
                }
            }
        }
        out[mark] = nsp as f32;
        // the nodes
        nodes.sort_unstable();
        nodes.dedup();
        out.push(nodes.len() as f32);
        for n in nodes {
            let nu = n as usize;
            let (kx, ky) = match &self.ed.city {
                Some(c) if nu < c.nn => (c.nx[nu], c.ny[nu]),
                _ => (self.nx[nu], self.ny[nu]),
            };
            // (a node the edits made: where the new section's end put it, before any move)
            let (kx, ky) = if self.ed.city.is_some() && nu >= self.ed.city.as_ref().unwrap().nn { self.node_key(nu).unwrap_or((kx, ky)) } else { (kx, ky) };
            out.extend_from_slice(&[n as f32, self.nx[nu], self.ny[nu], kx, ky, (self.noff[nu + 1] - self.noff[nu]) as f32, self.nrad[nu]]);
        }
        out
    }

    /// where a node the edits made stood before anything was moved (from the keys of the sections ending there)
    fn node_key(&self, n: usize) -> Option<(f32, f32)> {
        for q in self.noff[n] as usize..self.noff[n + 1] as usize {
            let k = self.key_of((self.nadj[q] >> 1) as usize);
            if k.a as usize == n {
                return Some((k.k[0], k.k[1]));
            }
            if k.b as usize == n {
                return Some((k.k[2], k.k[3]));
            }
        }
        None
    }
}

/// a new section's flags: paved (sections the editor draws are, unless the pipeline's own flags say otherwise)
const F_PAVED_ADD: u8 = crate::graph::F_PAVED;

/// timings of an apply's parts (native checks with PATHTIME=1 only)
pub(crate) struct Tm(#[cfg(not(target_arch = "wasm32"))] std::cell::Cell<Option<std::time::Instant>>);
impl Tm {
    pub(crate) fn new() -> Tm {
        #[cfg(not(target_arch = "wasm32"))]
        return Tm(std::cell::Cell::new(std::env::var("PATHTIME").ok().map(|_| std::time::Instant::now())));
        #[cfg(target_arch = "wasm32")]
        Tm()
    }
    #[allow(unused_variables)]
    pub(crate) fn at(&self, what: &str) {
        #[cfg(not(target_arch = "wasm32"))]
        if let Some(t) = self.0.get() {
            eprintln!("  {what}: {:.1} ms", t.elapsed().as_secs_f64() * 1e3);
            self.0.set(Some(std::time::Instant::now()));
        }
    }
}
