//! Porches (src/gen/porches.ts plans them): a porch's plan, in the balconies' SPEC floats with shape S_PORCH, laid out
//! in the balconies' parts and lists, so the balconies' renderer draws them with its own six meshes.
//!
//! The plan:
//!   0 shape (7)   1 kind (0 slab, 1 columns, 2 giant, 3 verandah, 4 canopy)   2..5 the wall points it spans (x, y),
//!   left to right along the counter-clockwise ring (out is to the right)   6 the roof's top (absolute)   7 posts (0
//!   Tuscan, 1 square, 2 steel, 3 round)   8 the floor's top   9 depth   10 the roof slab's thickness   11 columns
//!   across the front   12 rail (balcony.rs R_*, 11 none)   13 its height   14 steps   15 a step's rise   16 slab colour
//!   17 rail colour   18 post colour   19 floor colour   20 the ground in front   21 the fascia's depth   22 seed
//!   23 age   24 the posts' width   25 pattern   26 flags (P_*)   27 wall colour

use super::*;

const P_SCREEN_L: u32 = 1;
const P_SCREEN_R: u32 = 2;
const P_UNDER: u32 = 4;
const P_NO_POSTS: u32 = 8;
const P_ROOF_RAIL: u32 = 16;
const P_STEPS_WIDE: u32 = 32;
const K_CANOPY: u32 = 4;
const R_NONE: u32 = 11;
/// a step's tread (m)
const TREAD: f32 = 0.3;

impl BalconyLayout {
    /// returns the porch's centre and radius
    pub(super) fn porch(&mut self, s: &[f32]) -> (P, f32) {
        let kind = s[1] as u32;
        let a = P { x: s[2], y: s[3] };
        let b = P { x: s[4], y: s[5] };
        let (roof, posts, floor, d, t) = (s[6], s[7] as u32, s[8], s[9].max(0.5), s[10].max(0.06));
        let (ncol, rail, rh, steps, rise) = (s[11] as usize, s[12] as u32, s[13], s[14] as usize, s[15]);
        let (cs, cr, cp, cf, front, fascia) = (s[16], s[17], s[18], s[19], s[20], s[21]);
        let (pw, flags, cw) = (s[24].max(0.08), s[26] as u32, s[27]);
        let k = Look { base: floor, rh, rail, pat: s[25], cs, cr, ca: cp, cw, age: s[23], seed: s[22] };
        let dd = b.sub(a);
        let l = dd.len();
        if l < 0.5 {
            return (a, 1.0);
        }
        let u = dd.mul(1.0 / l);
        let nn = u.right();
        let head = heading(u);
        let mid = a.lerp(b, 0.5);
        let centre = mid.add(nn.mul(d * 0.5 + steps as f32 * TREAD * 0.5));
        let radius = (l * 0.5).hypot(d + steps as f32 * TREAD) + (roof - floor);
        let canopy = kind == K_CANOPY;

        // ---- the floor: a plinth down to the ground in front, its tiles on top
        if !canopy {
            let foot = front.min(floor - 0.2) - 0.1;
            self.put(L_BOX, mid, foot, head, [l, floor - 0.03 - foot, d, 1.0], [0.0, 1.0, 1.0, 0.0], cw, F_RENDER, &k);
            self.put(L_BOX, mid, floor - 0.03, head, [l - 0.04, 0.03, d - 0.02, 1.0], [0.0, 1.0, 1.0, 0.0], cf, F_CONCRETE, &k);
        }

        // ---- the steps: across the front, or a flight at the middle
        if steps > 0 {
            let sw = if flags & P_STEPS_WIDE != 0 { l - 0.1 } else { l.min(1.6 + 0.4 * (k.seed * 3.0).fract()) };
            for i in 1..=steps {
                let top = floor - i as f32 * rise;
                let o = mid.add(nn.mul(if canopy { 0.0 } else { d } + (i - 1) as f32 * TREAD));
                let foot = front - 0.1;
                if top - foot > 0.02 {
                    self.put(L_BOX, o, foot, head, [sw, top - foot, TREAD, 1.0], [0.0, 1.0, 1.0, 0.0], cf, F_CONCRETE, &k);
                }
            }
        }

        // ---- the columns or posts at the front's edge
        let inset = (pw * 0.5 + 0.08).min(d * 0.4);
        let top = roof - if flags & P_UNDER != 0 { 0.0 } else { t };
        let ph = top - floor;
        let mut cols: Vec<P> = Vec::new();
        if flags & P_NO_POSTS == 0 && ncol >= 1 && ph > 0.5 {
            let n = ncol.max(2);
            let e = (pw * 0.5 + 0.06).min(l * 0.2);
            for j in 0..n {
                cols.push(a.add(u.mul(e + (l - 2.0 * e) * j as f32 / (n - 1) as f32)).add(nn.mul(d - inset)));
            }
            for &p in &cols {
                match posts {
                    0 | 3 => {
                        // (a square plinth under a turned column)
                        self.post(L_BOX, p, u, floor, 0.12, pw * 1.45, cp, F_RENDER, &k);
                        self.put(L_LATHE, p, floor + 0.12, 0.0, [pw * 0.5, ph - 0.12, 0.0, 0.0], [if posts == 0 { 2.0 } else { 3.0 }, 0.0, 0.0, 0.0], cp, F_RENDER, &k);
                    }
                    2 => self.post(L_BOX, p, u, floor, ph, pw.min(0.12), cp, F_STEEL, &k),
                    _ => self.post(L_BOX, p, u, floor, ph, pw, cp, F_RENDER, &k),
                }
            }
        }

        // ---- the roof: a slab over it, its fascia round the outer edge (none under a balcony: that is its roof)
        if flags & P_UNDER == 0 {
            let over = if canopy { 0.05 } else { 0.12 };
            self.put(L_BOX, mid, roof - t, head, [l + 2.0 * over, t, d + over, 1.0], [0.0, 1.0, 1.0, 1.0], cs, F_RENDER, &k);
            if fascia > t + 0.02 {
                let e0 = a.sub(u.mul(over)).add(nn.mul(d + over - 0.06));
                let e1 = b.add(u.mul(over)).add(nn.mul(d + over - 0.06));
                self.bar(L_BOX, e0, e1, roof - fascia, fascia, 0.12, cs, F_RENDER, &k);
                for (p, q) in [(a.sub(u.mul(over)), e0), (b.add(u.mul(over)), e1)] {
                    let w = q.sub(p).len();
                    if w > 0.2 {
                        self.bar(L_BOX, p, q, roof - fascia, fascia, 0.12, cs, F_RENDER, &k);
                    }
                }
            }
            // a rail round the roof: a balcony on it, its door the openings' (none yet: a plain wall behind)
            if flags & P_ROOF_RAIL != 0 {
                let ins = 0.12;
                let run = [a.add(nn.mul(ins)), a.add(nn.mul(d - ins)), b.add(nn.mul(d - ins)), b.add(nn.mul(ins))];
                let kr = Look { base: roof, rh: 0.95, rail: if rail == R_NONE { 0 } else { rail }, pat: k.pat, cs, cr, ca: cp, cw, age: k.age, seed: k.seed };
                self.rail_run(&run, &kr);
            }
        }

        // ---- the rail between the columns: the sides, and the front either side of the steps
        if rail != R_NONE && !canopy {
            let ins = 0.12;
            let fl = a.add(nn.mul(d - ins));
            let fr = b.add(nn.mul(d - ins));
            let side_l = [a.add(nn.mul(0.05)), fl];
            let side_r = [fr, b.add(nn.mul(0.05))];
            self.rail_run(&side_l, &k);
            self.rail_run(&side_r, &k);
            // (a gap at the door's flight; no rail across a front that is all steps)
            if flags & P_STEPS_WIDE == 0 {
                let gap = l.min(1.6 + 0.4 * (k.seed * 3.0).fract()) * 0.5 + 0.05;
                let ml = mid.add(nn.mul(d - ins)).sub(u.mul(gap));
                let mr = mid.add(nn.mul(d - ins)).add(u.mul(gap));
                if ml.sub(fl).len() > 0.3 {
                    self.rail_run(&[fl, ml], &k);
                }
                if fr.sub(mr).len() > 0.3 {
                    self.rail_run(&[mr, fr], &k);
                }
            }
        }

        // ---- a breeze-block screen at a side, the floor to the roof's underside
        if !canopy {
            for (on, p) in [(flags & P_SCREEN_L != 0, a), (flags & P_SCREEN_R != 0, b)] {
                if !on {
                    continue;
                }
                let h = top - floor;
                let o = p.add(nn.mul(d * 0.5 - 0.06));
                // (the card in the plane out from the wall; its pattern the perforated panels')
                let hd = if p.x == a.x && p.y == a.y { heading(nn) } else { heading(nn.mul(-1.0)) };
                self.put(L_CARD, o, floor, hd, [d - 0.24, h, 0.0, 0.0], [4.0 + ((k.pat as u32) % 2) as f32, k.pat, 0.0, 0.0], cw, F_RENDER, &k);
                self.post(L_BOX, p.add(nn.mul(0.06)), nn, floor, h, 0.12, cw, F_RENDER, &k);
            }
        }
        (centre, radius)
    }
}
