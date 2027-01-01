//! The street of a project that is not the city (the Cars pack, src/player/packs/cars.ts): the cars somebody placed stand where the city's
//! verge spots would have theirs, drawn by the same groups, and the roads drawn there fill by one number (vehicles a kilometre of lane) and
//! a share for each kind, in place of the city's mix and its map of busy districts. Nothing of it runs in the city (`Sim::own` is None).
//!
//! Cost: once a second a pass over the placed cars for those in range, up to the preset's cap, the nearest first. The traffic goes round, or
//! stops for, those that stand in a road, as it does for what the game leaves there (game.rs): which do is found when a car or a road changes.

use crate::game::{OB_CAP, OB_REC, OK_THING};
use crate::{Sim, N_MODEL, N_ROLE};
use wasm_bindgen::prelude::*;

/// floats a placed car: east, north, height, the way it faces (rad clockwise from north), model, colour (0xRRGGBB), 1 its lamps lit
pub const REC: usize = 7;

#[derive(Default)]
pub struct Own {
    /// the placed cars, REC floats each
    pub cars: Vec<f32>,
    /// which stand in a road's way
    in_road: Vec<bool>,
    /// vehicles a kilometre of lane, and each role's share of them (all 0: none drive)
    pub per_km: f32,
    pub mix: [f32; N_ROLE],
    /// so many on the road at most: what the roads in range come to at that. (In the city what leaves a road's list has gone elsewhere; here
    /// the roads are all there are, and each was filled again as often as it stood empty)
    pub most: usize,
    /// those in range, by how far (scratch)
    pick: Vec<(f32, u32)>,
}

impl Own {
    pub fn role(&self, u: f32) -> Option<u8> {
        let all: f32 = self.mix.iter().sum();
        let mut left = u * all;
        for (r, &w) in self.mix.iter().enumerate() {
            if w > 0.0 {
                if left < w {
                    return Some(r as u8);
                }
                left -= w;
            }
        }
        self.mix.iter().rposition(|&w| w > 0.0).map(|r| r as u8)
    }
}

#[wasm_bindgen]
impl Sim {
    /// the cars placed in the project (REC floats each), all of them
    pub fn own_cars(&mut self, d: &[f32]) {
        let n = d.len() / REC * REC;
        self.own.get_or_insert_default().cars = d[..n].to_vec();
        self.own_roads();
        self.own_parked();
    }
    /// how the project's roads fill: vehicles a kilometre of lane, each role's share. The street is emptied and filled again
    pub fn own_traffic(&mut self, per_km: f32, mix: &[f32]) {
        let o = self.own.get_or_insert_default();
        o.per_km = per_km.max(0.0);
        o.most = 0;
        for r in 0..N_ROLE {
            o.mix[r] = mix.get(r).copied().unwrap_or(0.0).max(0.0);
        }
        self.clear_vehicles();
        self.warm = 2.5;
        self.own_parked();
    }
}

impl Sim {
    /// which of the placed cars stand in a road: asked when they or the roads change
    pub(crate) fn own_roads(&mut self) {
        let Some(mut o) = self.own.take() else { return };
        let g = &self.g;
        o.in_road.clear();
        for c in o.cars.chunks_exact(REC) {
            let (x, y, m) = (c[0], c[1], (c[4].max(0.0) as usize).min(N_MODEL - 1));
            let (fe, fn_) = (c[3].sin(), c[3].cos());
            let on = (0..g.n_edges()).any(|e| {
                if g.elf[e] as u32 + g.elb[e] as u32 == 0 {
                    return false;
                }
                let (p0, pn) = (g.ep0[e] as usize, g.epn[e] as usize);
                (p0..(p0 + pn).saturating_sub(1)).any(|k| {
                    let (ax, ay) = (g.px[k], g.py[k]);
                    let (dx, dy) = (g.px[k + 1] - ax, g.py[k + 1] - ay);
                    let l2 = (dx * dx + dy * dy).max(1e-6);
                    let t = (((x - ax) * dx + (y - ay) * dy) / l2).clamp(0.0, 1.0);
                    let (ex, ey) = (x - ax - dx * t, y - ay - dy * t);
                    // (how far it reaches across the road, by the way it is turned)
                    let l = l2.sqrt();
                    let (along, across) = (((fe * dx + fn_ * dy) / l).abs(), ((fe * dy - fn_ * dx) / l).abs());
                    let reach = across * self.model_len[m] * 0.5 + along * self.model_wid[m] * 0.5;
                    (ex * ex + ey * ey).sqrt() < g.ehw[e] + reach + 0.3
                })
            });
            o.in_road.push(on);
        }
        self.own = Some(o);
    }

    /// the placed cars in range into the parked list, and those in a road's way into what the traffic goes round
    pub(crate) fn own_parked(&mut self) {
        let Some(mut o) = self.own.take() else { return };
        let r = self.cfg.veh_radius;
        let (cx, cy) = (self.cam.x, self.cam.y);
        let g = &self.g;
        let km: f32 = (0..g.n_edges()).filter(|&e| {
            let k = g.ep0[e] as usize + g.epn[e] as usize / 2;
            (g.px[k] - cx).powi(2) + (g.py[k] - cy).powi(2) < r * r
        }).map(|e| g.elen[e] * (g.elf[e] + g.elb[e]) as f32 * 0.001).sum();
        o.most = (km * o.per_km).round() as usize;
        o.pick.clear();
        for (k, c) in o.cars.chunks_exact(REC).enumerate() {
            let d2 = (c[0] - cx).powi(2) + (c[1] - cy).powi(2);
            if d2 < r * r {
                o.pick.push((d2, k as u32));
            }
        }
        if o.pick.len() > self.k.cap && self.k.cap > 0 {
            o.pick.select_nth_unstable_by(self.k.cap - 1, |a, b| a.0.total_cmp(&b.0));
            o.pick.truncate(self.k.cap);
        }
        // (in the order they were placed, so that a car keeps its record while the camera moves)
        o.pick.sort_unstable_by_key(|p| p.1);
        let mut obs = 0;
        self.k.n = 0;
        for &(d2, k) in o.pick.iter().take(self.k.cap) {
            let c = &o.cars[k as usize * REC..][..REC];
            let m = (c[4].max(0.0) as usize).min(N_MODEL - 1);
            let p = &mut self.k;
            let n = p.n;
            p.n += 1;
            (p.x[n], p.y[n], p.z[n]) = (c[0], c[1], c[2]);
            // (the way it faces, as the yaw the shaders turn models by)
            p.h[n] = c[3].sin().atan2(-c[3].cos());
            p.model[n] = m as u8;
            p.kind[n] = self.model_role[m];
            p.flags[n] = if c[6] > 0.5 { 4 } else { 0 };
            p.col[n] = crate::util::pack_hex(c[5] as u32);
            p.spot[n] = k;
            p.born[n] = self.t;
            // (no nearer than the traffic itself can be to matter: those nearest the eye when there are more)
            if o.in_road[k as usize] && obs < OB_CAP && d2 < 400.0 * 400.0 {
                self.gm.obs[4 + obs * OB_REC..4 + (obs + 1) * OB_REC].copy_from_slice(&[c[0], c[1], c[2], c[3].sin(), c[3].cos(), self.model_len[m] * 0.5, self.model_wid[m] * 0.5, 0.0, 0.0,
                    OK_THING, 0.0, 0.0, -1.0, -1.0, -1.0, -1.0]);
                obs += 1;
            }
        }
        self.gm.n = obs;
        self.own = Some(o);
    }
}

/// The roads drawn, cut where they cross and where one closes on itself, so that every crossing is a junction (edits.rs joins only a road's
/// ends, for the city's roads pass over and under each other; a project's lie on its floor). `d` as `paths_edit` takes it
pub(crate) fn cut(d: &[f32]) -> Vec<f32> {
    /// an end this near a crossing is joined to the other road as it is (edits.rs JOIN_ROAD), and nothing is cut
    const END: f32 = 2.5;
    const FIXED: usize = 14;
    let mut out = Vec::with_capacity(d.len() * 2);
    let mut roads: Vec<(usize, Vec<[f32; 2]>, Vec<f32>)> = Vec::new();   // (where its record starts, its points, how far along each is)
    let mut o = 0;
    while o + FIXED + 1 < d.len() && d[o] as u32 == crate::edits::OP_ADD {
        let nc = d[o + FIXED].max(0.0) as usize;
        let at = o + FIXED + 1 + nc;
        let np = d.get(at).map_or(0, |v| v.max(0.0) as usize);
        if at + 1 + 2 * np > d.len() {
            break;
        }
        let mut p: Vec<[f32; 2]> = d[at + 1..at + 1 + 2 * np].chunks_exact(2).map(|q| [q[0], q[1]]).collect();
        p.dedup_by(|a, b| (a[0] - b[0]).hypot(a[1] - b[1]) < 0.05);
        let mut l = vec![0.0f32; p.len()];
        for k in 1..p.len() {
            l[k] = l[k - 1] + (p[k][0] - p[k - 1][0]).hypot(p[k][1] - p[k - 1][1]);
        }
        roads.push((o, p, l));
        o = at + 1 + 2 * np;
    }
    // ---- where they cross: each road's cuts, how far along it and the point
    let mut cuts: Vec<Vec<(f32, [f32; 2])>> = vec![Vec::new(); roads.len()];
    let segs: Vec<(usize, usize, [f32; 4])> = roads.iter().enumerate().flat_map(|(r, (_, p, _))| (1..p.len()).map(move |k| {
        let (a, b) = (p[k - 1], p[k]);
        (r, k, [a[0].min(b[0]), a[1].min(b[1]), a[0].max(b[0]), a[1].max(b[1])])
    })).collect();
    for (i, &(ra, ka, ba)) in segs.iter().enumerate() {
        for &(rb, kb, bb) in &segs[i + 1..] {
            if ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1] || ra == rb && kb <= ka + 1 {
                continue;
            }
            let (a, b, c, e) = (roads[ra].1[ka - 1], roads[ra].1[ka], roads[rb].1[kb - 1], roads[rb].1[kb]);
            let (ux, uy, vx, vy) = (b[0] - a[0], b[1] - a[1], e[0] - c[0], e[1] - c[1]);
            let w = ux * vy - uy * vx;
            if w.abs() < 1e-6 {
                continue;
            }
            let t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / w;
            let u = ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / w;
            if !(0.0..=1.0).contains(&t) || !(0.0..=1.0).contains(&u) {
                continue;
            }
            let (sa, sb) = (roads[ra].2[ka - 1] + t * ux.hypot(uy), roads[rb].2[kb - 1] + u * vx.hypot(vy));
            let (la, lb) = (roads[ra].2[roads[ra].2.len() - 1], roads[rb].2[roads[rb].2.len() - 1]);
            if sa < END || sa > la - END || sb < END || sb > lb - END {
                continue;
            }
            let p = [a[0] + t * ux, a[1] + t * uy];
            cuts[ra].push((sa, p));
            cuts[rb].push((sb, p));
        }
    }
    // ---- each piece a record with its road's settings
    for ((at, p, l), mut c) in roads.into_iter().zip(cuts) {
        if p.len() < 2 {
            continue;
        }
        c.sort_by(|a, b| a.0.total_cmp(&b.0));
        c.dedup_by(|a, b| (a.0 - b.0).abs() < 0.5);
        c.push((l[l.len() - 1], p[p.len() - 1]));
        let mut k = 1;
        let mut from = p[0];
        for (s, end) in c {
            let mut piece = vec![from];
            while k < p.len() - 1 && l[k] < s - 0.05 {
                piece.push(p[k]);
                k += 1;
            }
            piece.push(end);
            from = end;
            // (a road that comes back to where it starts: two halves, for a section runs between two junctions)
            let mut put = |q: &[[f32; 2]]| {
                out.extend_from_slice(&d[at..at + FIXED]);
                out.extend([0.0, q.len() as f32]);
                out.extend(q.iter().flatten());
            };
            let (a, z) = (piece[0], piece[piece.len() - 1]);
            if piece.len() > 3 && (a[0] - z[0]).hypot(a[1] - z[1]) < 0.75 {
                let m = piece.len() / 2;
                put(&piece[..=m]);
                put(&piece[m..]);
            } else {
                put(&piece);
            }
        }
    }
    out.extend_from_slice(&d[o..]);
    out
}

/// for the native check (examples/owncheck.rs)
#[cfg(not(target_arch = "wasm32"))]
impl Sim {
    /// the traffic's boxes: middle (east, north), way (unit east, north), length, width, role, speed
    pub fn vehicle_boxes(&self) -> Vec<[f32; 8]> {
        let v = &self.v;
        (0..v.hi).filter(|&i| v.alive[i]).map(|i| [v.x[i], v.y[i], v.fe[i], v.fn_[i], v.len[i], v.wid[i], v.kind[i] as f32, v.v[i]]).collect()
    }
}
