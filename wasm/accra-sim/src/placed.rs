//! Signals set while the game runs: a traffic light placed in the editor where the city has none (Kobina, 21 Oct 2026:
//! "when a traffic light is placed, it joins the signal system and vehicles must obey"). The page asks where the
//! junction near it is and what enters it (`signal_probe`), works out the timing as the pipeline's sites have it
//! (src/traffic/placedSignals.ts), and gives each approach its stop line and timing (`signal_set`); vehicles and people
//! then treat it as any signal from traffic.bin (veh.rs, ped.rs read `esig`). Taken away with `signal_clear`.
//!
//! Cost: a few grid cells and a handful of nodes on an edit; nothing a step.

use crate::graph::{Graph, NO_SIG};

/// a junction's nodes: within this of the one nearest the light (a dual carriageway's crossing is four nodes)
const CLUSTER: f32 = 32.0;
/// how far back from the light a crossing's stop lines stand, each way
const CROSSING_BACK: f32 = 3.0;

impl Graph {
    #[inline]
    fn degree(&self, n: usize) -> usize {
        (self.noff[n + 1] - self.noff[n]) as usize
    }

    /// The junction nearest (x, y) within `reach` m (a node where three or more roads meet, and the others of the same
    /// junction near it), every road entering it from outside an approach with its stop line where vehicles wait there
    /// now; or, with none, the road nearest within 15 m, both ways, its stop lines `CROSSING_BACK` m short of the point
    /// (a crossing). Out: [kind (0 junction, 1 crossing), junction x, y, then per approach: directed edge, the stop
    /// line's distance along it, the line's middle x, y, direction of travel (degrees clockwise from north), the width
    /// its lanes span, lanes]. Empty: no road near.
    pub fn signal_probe(&self, x: f32, y: f32, reach: f32) -> Vec<f32> {
        let g = &self.grid;
        // the junction node nearest
        let (mut best, mut bd) = (usize::MAX, reach * reach);
        for j in g.row(y - reach)..=g.row(y + reach) {
            for i in g.col(x - reach)..=g.col(x + reach) {
                for &e in g.cell_items(i, j) {
                    for n in [self.ea[e as usize] as usize, self.eb[e as usize] as usize] {
                        if self.degree(n) < 3 {
                            continue;
                        }
                        let d2 = (self.nx[n] - x).powi(2) + (self.ny[n] - y).powi(2);
                        if d2 < bd {
                            bd = d2;
                            best = n;
                        }
                    }
                }
            }
        }
        let mut out = Vec::new();
        if best != usize::MAX {
            // its junction: the nodes linked to it by short roads that are junction nodes too, near it
            let mut nodes = vec![best];
            let mut k = 0;
            while k < nodes.len() && nodes.len() < 12 {
                let n = nodes[k];
                for q in self.noff[n] as usize..self.noff[n + 1] as usize {
                    let de = self.nadj[q];
                    let m = self.end_node(de) as usize;
                    let near = (self.nx[m] - self.nx[best]).hypot(self.ny[m] - self.ny[best]) < CLUSTER;
                    if near && self.degree(m) >= 3 && !nodes.contains(&m) && self.elen[(de >> 1) as usize] < CLUSTER {
                        nodes.push(m);
                    }
                }
                k += 1;
            }
            let (mut cx, mut cy) = (0.0, 0.0);
            for &n in &nodes {
                cx += self.nx[n];
                cy += self.ny[n];
            }
            out.extend_from_slice(&[0.0, cx / nodes.len() as f32, cy / nodes.len() as f32]);
            for &n in &nodes {
                for q in self.noff[n] as usize..self.noff[n + 1] as usize {
                    let leave = self.nadj[q];
                    let arrive = leave ^ 1;
                    let e = (leave >> 1) as usize;
                    // a road inside the junction, or one no traffic arrives by, has no stop line
                    if nodes.contains(&(self.end_node(leave) as usize)) || self.lanes(arrive) == 0 {
                        continue;
                    }
                    let len = self.elen[e];
                    let s = (len - self.nrad[n].min(len * 0.5)).max(0.5);
                    self.push_approach(&mut out, arrive, s);
                }
            }
            return out;
        }
        if let Some((e, along, _)) = self.nearest_edge(x, y, 15.0) {
            out.extend_from_slice(&[1.0, x, y]);
            let len = self.elen[e];
            for d in 0..2u32 {
                let de = e as u32 * 2 + d;
                if self.lanes(de) == 0 {
                    continue;
                }
                let at = if d == 0 { along } else { len - along };
                self.push_approach(&mut out, de, (at - CROSSING_BACK).max(0.5));
            }
        }
        out
    }

    fn push_approach(&self, out: &mut Vec<f32>, de: u32, s: f32) {
        let e = (de >> 1) as usize;
        let a = self.at_de(de, s);
        let lanes = self.lanes(de);
        let hd = a.tx.atan2(a.ty).to_degrees().rem_euclid(360.0);
        // the middle of the lanes it spans (a two-way road's are right of the centre line)
        let mid = if self.elb[e] == 0 || self.elf[e] == 0 { 0.0 } else { self.ehw[e] * 0.5 };
        out.extend_from_slice(&[de as f32, s, a.x + a.ty * mid, a.y - a.tx * mid, hd, self.lane_w(e) * lanes as f32, lanes as f32]);
    }

    /// Stop lines on directed edges with their timing: per edge its stop line's distance along it, and three numbers
    /// (cycle, when its green begins in the cycle, the green's length) on the signals' clock. An edge that has a
    /// signal from traffic.bin keeps it.
    pub fn signal_set(&mut self, des: &[u32], stops: &[f32], timing: &[f32]) {
        for (i, &de) in des.iter().enumerate() {
            let (e, d) = ((de >> 1) as usize, (de & 1) as usize);
            if e >= self.esig.len() || i >= stops.len() || timing.len() < i * 3 + 3 {
                continue;
            }
            let ai = self.appr.len() / 3;
            if ai >= NO_SIG as usize {
                return;
            }
            if self.esig[e][d] != NO_SIG && (self.esig[e][d] as usize) < self.appr_city {
                continue;
            }
            self.appr.extend_from_slice(&timing[i * 3..i * 3 + 3]);
            self.esig[e][d] = ai as u16;
            self.esigs[e][d] = stops[i];
        }
    }

    /// Take run-time stop lines away (the city's own stay).
    /// The city's approaches' timing as the game's lights have it (src/traffic/signals.ts timingTable: cycle, green
    /// start, green, by approach in signals.json's order), and amber and all-red. traffic.bin's was written from
    /// signals.json when the lane graph was made; one written since (the roads stage) left vehicles stopping on other
    /// timings than the lights showed. False, and nothing changed, where the counts differ: the lane graph is older
    /// than signals.json's sites.
    pub fn signal_city(&mut self, timing: &[f32], amber: f32, all_red: f32) -> bool {
        if timing.len() != self.appr_city * 3 {
            return false;
        }
        self.appr[..timing.len()].copy_from_slice(timing);
        self.amber = amber;
        self.all_red = all_red;
        true
    }

    /// The city's own stop lines (traffic.bin's) on these directed edges turned off (a junction whose traffic lights
    /// were all taken out in the editor: it is crossed as an unsignalled one), or back on as they were.
    pub fn signal_off(&mut self, des: &[u32], off: bool) {
        for &de in des {
            let (e, d) = ((de >> 1) as usize, (de & 1) as usize);
            if e >= self.esig.len() {
                continue;
            }
            if off {
                if self.esig[e][d] != NO_SIG && (self.esig[e][d] as usize) < self.appr_city {
                    self.sig_off.push((de, self.esig[e][d], self.esigs[e][d]));
                    self.esig[e][d] = NO_SIG;
                }
            } else if let Some(k) = self.sig_off.iter().position(|o| o.0 == de) {
                let (_, a, s) = self.sig_off.swap_remove(k);
                self.esig[e][d] = a;
                self.esigs[e][d] = s;
            }
        }
    }

    /// Take run-time stop lines away (the city's own stay: `signal_off` turns those off).
    pub fn signal_clear(&mut self, des: &[u32]) {
        for &de in des {
            let (e, d) = ((de >> 1) as usize, (de & 1) as usize);
            if e < self.esig.len() && self.esig[e][d] != NO_SIG && self.esig[e][d] as usize >= self.appr_city {
                self.esig[e][d] = NO_SIG;
            }
        }
    }
}
