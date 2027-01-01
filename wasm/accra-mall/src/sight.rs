//! What of the mall can be seen from the eye, asked every frame: the plan's walls are drawn into a ring of directions round the eye, each keeping how far one sees that way, and a shop,
//! its front, an aisle of it, a door or a kiosk is drawn only where some direction in the picture reaches it. About two thirds of what was drawn of the shops on High lay behind their
//! walls or beside the picture (30 Dec 2026, tools/perf/drawaudit.mjs). The upper floor is not asked: from there, and of it from below, all is as before.
use super::*;
/// directions round the eye: 0.088 degrees each, 1.9 of a 1920 wide picture's columns at its middle
const N: usize = 4096;
const TURN: f32 = std::f32::consts::TAU;
/// how far behind where the sight ends a front may stand and still count, straight through it (seen along itself that is far more along the way one looks): a sign's depth (m)
const SLACK: f32 = 0.35;
#[derive(Default)]
pub struct Sight { ways: Vec<[f32; 2]>, far: Vec<f32>, blinds: Vec<[f32; 4]>, /** each shop's open sides and 0.45 m out before them, then the gates */ fronts: Vec<Vec<[f32; 4]>>, now: Vec<u8> }

impl Sight {
    fn set(&mut self) {
        if self.ways.is_empty() { self.ways = (0..N).map(|i| { let a = (i as f32 + 0.5) * TURN / N as f32; [a.cos(), a.sin()] }).collect(); self.far = vec![0.0; N]; }
    }
    /// the ring as far as one likes along every way in the picture, and nothing beside it
    fn look(&mut self, half: f32, dx: f32, dy: f32) {
        if half >= TURN * 0.5 { self.far.fill(1e9); return; }
        self.far.fill(0.0); let t = dy.atan2(dx); let (i, j) = Self::span(t - half, t + half, 1.0); for k in i..=j.min(i + N as i32 - 1) { self.far[(k as usize) & (N - 1)] = 1e9; }
    }
    /// the directions a thing between two bearings covers, `more` of them round it
    fn span(a: f32, b: f32, more: f32) -> (i32, i32) { let k = N as f32 / TURN; ((a * k - 0.5 - more).ceil() as i32, (b * k - 0.5 + more).floor() as i32) }
    /// a line from the eye's own place, as the bearings of its ends with the first the smaller (it never turns through half a circle), and what is needed to know how far along each way it is
    fn line(e: [f32; 2], w: &[f32; 4]) -> Option<(f32, f32, [f32; 2], f32)> {
        let (mut a, mut b) = ([w[0] - e[0], w[1] - e[1]], [w[2] - e[0], w[3] - e[1]]); let mut x = a[0] * b[1] - a[1] * b[0]; if x.abs() < 1e-5 { return None; }
        if x < 0.0 { std::mem::swap(&mut a, &mut b); x = -x; }
        let ta = a[1].atan2(a[0]); let mut tb = b[1].atan2(b[0]); if tb < ta { tb += TURN; }
        Some((ta, tb, [b[0] - a[0], b[1] - a[1]], x))
    }
    fn blind(&mut self, e: [f32; 2], w: &[f32; 4]) {
        let Some((ta, tb, d, x)) = Self::line(e, w) else { return }; let (i, j) = Self::span(ta, tb, 0.0);
        for k in i..=j { let k = (k as usize) & (N - 1); let u = self.ways[k]; let t = x / (u[0] * d[1] - u[1] * d[0]).max(1e-6); if t < self.far[k] { self.far[k] = t; } }
    }
    /// is any of a line in sight; asked a little past its ends
    fn sees(&self, e: [f32; 2], w: &[f32; 4], slack: f32) -> bool {
        let Some((ta, tb, d, x)) = Self::line(e, w) else { return true }; let (i, j) = Self::span(ta, tb, 2.0);
        let slack = slack * d[0].hypot(d[1]); (i..=j).any(|k| { let k = (k as usize) & (N - 1); let u = self.ways[k]; let c = u[0] * d[1] - u[1] * d[0]; c > 1e-6 && x < (self.far[k] + 12.0f32.min(slack / c)) * c && self.far[k] > 0.0 })
    }
    /// is any of what stands within `r` of a place in sight
    fn sees_round(&self, e: [f32; 2], c: [f32; 2], r: f32) -> bool {
        let v = [c[0] - e[0], c[1] - e[1]]; let d = v[0].hypot(v[1]); if d < r + 0.4 { return true; }
        let (t, h) = (v[1].atan2(v[0]), (r / d).asin()); let (i, j) = Self::span(t - h, t + h, 1.0); (i..=j).any(|k| self.far[(k as usize) & (N - 1)] > d - r)
    }
}
#[wasm_bindgen]
impl Mall {
    /// Looks round from an eye there (`z` its feet) that looks along (`dx`, `dy`, `dz` up), its picture `tw` and `th` to either side of its middle a metre off (`tw` nothing: all round).
    /// True when `sights` came out another
    #[allow(clippy::too_many_arguments)]
    pub fn sight(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32, tw: f32, th: f32) -> bool {
        // (the picture's corners are the farthest round; looking so far up or down that its edge passes overhead or underfoot, they are all round)
        let flat = dx.hypot(dy); let deep = flat - th * dz.abs(); let half = if tw <= 0.0 || deep < 0.05 { TURN } else { (tw / deep).atan() + 0.03 };
        let mut s = std::mem::take(&mut self.sight); s.set(); let parts = self.parts.len(); let fronts = self.units.len() + self.gates.len() / 4;
        if s.fronts.len() != fronts {
            // (the plan's returns by a gate's ends stand outside, where nothing is drawn of them)
            let by = |x: f32, y: f32| self.gates.chunks_exact(2).any(|g| (g[0] - x).hypot(g[1] - y) < 1.2); s.blinds = self.blinds().filter(|w| (w[2] - w[0]).hypot(w[3] - w[1]) > 0.08 && !(by(w[0], w[1]) && by(w[2], w[3]))).collect();
            s.fronts = self.units.iter().map(|u| (0..u.ring.len()).filter(|&i| u.kinds[i] == 2).flat_map(|i| { let (a, b, _, o, _) = u.edge(i); [0.0, 0.45].map(|k| [a[0] + o[0] * k, a[1] + o[1] * k, b[0] + o[0] * k, b[1] + o[1] * k]) }).collect()).chain(self.gates.chunks_exact(4).map(|g| vec![[g[0], g[1], g[2], g[3]]])).collect();
        }
        let rooms = self.rooms(); let e = [x, y]; let n = parts + rooms + fronts + self.leaves.len(); let mut new = Vec::with_capacity(n);
        if self.branch {
            // (another building's walls are not known here: which of its parts are looked into is told, and of those a shop is seen from before its front alone, or from within it, where the picture reaches it)
            s.look(half, dx, dy); let on = |i: usize| self.units.get(i).is_some_and(|u| self.open >> u.part & 1 == 1); let within = |i: usize| self.units.get(i).is_some_and(|u| (u.z - z).abs() < 2.5 && off_ring(&u.ring, x, y) < 0.6);
            let front: Vec<bool> = (0..fronts).map(|i| on(i) && (within(i) || s.fronts[i].is_empty() || s.fronts[i].iter().any(|w| s.sees(e, w, SLACK)))).collect();
            let shop: Vec<bool> = (0..self.units.len()).map(|i| on(i) && (within(i) || s.fronts[i].is_empty() || s.fronts[i].chunks_exact(2).any(|w| { let (w, o) = (w[0], w[1]); (x - w[0]) * (o[0] - w[0]) + (y - w[1]) * (o[1] - w[1]) > -0.05 && s.sees(e, &w, 0.1) }))).collect();
            let of = |i: usize| shop.get(i).copied().unwrap_or(false) as u8; new.extend(self.parts.iter().map(|p| (of(p.shop) == 1 && (p.whole || s.sees_round(e, p.c, p.r + 1.0))) as u8)); new.extend((0..rooms).map(of)); new.extend(front.iter().map(|&v| v as u8)); new.extend(self.leaves.iter().map(|l| front.get(l.shop as usize).copied().unwrap_or(false) as u8));
        } else if self.bare || !(-3.0..=cinema::HALF).contains(&z) { new.resize(n, 1u8); } else {
            // (nothing beside the picture: as if one saw no way at all there)
            s.look(half, dx, dy);
            for i in 0..s.blinds.len() { let w = s.blinds[i]; s.blind(e, &w); }
            let home = self.units.iter().position(|u| !u.up && off_ring(&u.ring, x, y) == 0.0); let up = home.map(|i| fit::gaps(&self.units[i], e));
            // (a place upstairs has its counter and its tables out before its ring)
            let above: Vec<bool> = self.units.iter().map(|u| u.up && up.as_ref().is_none_or(|g| fit::in_sight(g, &u.ring, 4.0))).collect();
            // (what is in a shop, through an open side one stands before; its front, with its sign, from beside it too)
            let shop: Vec<bool> = self.units.iter().enumerate().map(|(i, u)| home == Some(i) || above[i] || !u.up && (s.fronts[i].is_empty() || s.fronts[i].chunks_exact(2).any(|w| { let (w, o) = (w[0], w[1]); (x - w[0]) * (o[0] - w[0]) + (y - w[1]) * (o[1] - w[1]) > -0.05 && s.sees(e, &w, 0.1) }))).collect();
            // (the open court is one: its plants and its water stand beyond its tables)
            let court = off_ring(&self.court_ring, x, y) < 0.5 || { let r = &self.court_ring; (0..r.len()).any(|i| { let (a, b) = (r[i], r[(i + 1) % r.len()]); s.sees(e, &[a[0], a[1], b[0], b[1]], 0.3) }) };
            new.extend(self.parts.iter().map(|p| match self.units.get(p.shop) { Some(u) => shop[p.shop] && (u.up || p.whole || s.sees_round(e, p.c, p.r + 1.0)), None if p.shop == self.units.len() => court, None => s.sees_round(e, p.c, p.r) } as u8));
            // (a shop's walls, counters and lamps are one mesh, wherever its goods are)
            let kiosk = |i: usize| self.parts.iter().any(|p| p.shop == i && s.sees_round(e, p.c, p.r + 1.0)); new.extend((0..rooms).map(|i| match shop.get(i) { Some(&v) => v, None if i == shop.len() => court, None => kiosk(i) } as u8));
            new.extend((0..fronts).map(|i| (home == Some(i) || above.get(i) == Some(&true) || s.fronts[i].is_empty() || s.fronts[i].iter().any(|w| s.sees(e, w, SLACK))) as u8));
            new.extend(self.leaves.iter().map(|l| (l.o[2] > cinema::HALF || s.sees_round(e, [l.o[0], l.o[1]], l.w + 0.3)) as u8));
        }
        let changed = new != s.now; s.now = new; self.sight = s; changed
    }
    /// the shops, the court, and the kiosks that have anything in them
    pub fn rooms(&self) -> usize { self.parts.iter().map(|p| p.shop + 1).max().unwrap_or(0).max(self.units.len()) }
    /// 1 where it is in sight: each lot (as `levels`), each shop's room (`rooms`), each shop's front and each gate (as `fronts_near`), each door's leaf (as `leaves_near`)
    pub fn sights(&self) -> Vec<u8> { self.sight.now.clone() }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_shop_round_the_corner_or_behind_one_is_out_of_sight() {
        let ring = |x: f32, y: f32| [x, y, x + 8.0, y, x + 8.0, y + 6.0, x, y + 6.0];
        let mut m = Mall::new(vec![], vec![], vec![], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        // two shops side by side open to the south, and one behind the first that opens to the north
        for (r, k) in [(ring(0.0, 0.0), vec![2, 0, 0, 0]), (ring(8.0, 0.0), vec![2, 0, 0, 0]), (ring(0.0, 6.0), vec![0, 0, 2, 0])] { let door = k.iter().position(|&v| v == 2).unwrap() as i32; m.unit(&r, k, door, vec![], 0, 0, 1, 0, 0, 0, &[1, 0, 0, 0, 0, 1]); }
        let all = 0.0; let see = |m: &mut Mall, x: f32, y: f32, d: [f32; 2], tw: f32| { m.sight(x, y, 0.0, d[0], d[1], 0.0, tw, 0.6); m.sights()[3..6].to_vec() };
        assert_eq!(see(&mut m, 4.0, -5.0, [0.0, 1.0], all), [1, 1, 0], "from the walkway before them"); assert_eq!(see(&mut m, 4.0, 20.0, [0.0, 1.0], all), [0, 0, 1], "from behind");
        // (the next one's sign hangs out before it, and is seen from in the first)
        assert_eq!(see(&mut m, 4.0, 3.0, [0.0, 1.0], all), [1, 1, 0], "from in the first"); assert_eq!(m.sights()[..3], [1, 0, 0], "what is in the next one is not"); assert_eq!(see(&mut m, 4.0, -5.0, [0.0, -1.0], 0.8), [0, 0, 0], "turned away");
        assert_eq!(see(&mut m, -30.0, -0.5, [0.0, -1.0], 0.8), [0, 0, 0], "beside the picture");
        assert_eq!(see(&mut m, -30.0, -0.5, [1.0, 0.0], 0.8), [1, 1, 1], "along the row, the far one's sign past its corner"); assert!(!m.sight(-30.0, -0.5, 0.0, 1.0, 0.0, 0.0, 0.8, 0.6), "the same again"); m.ask_walls(false); assert_eq!(see(&mut m, 4.0, -5.0, [0.0, 1.0], all), [1, 1, 1], "all of it");
    }
}
