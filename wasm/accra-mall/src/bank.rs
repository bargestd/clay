//! A bank's hall (Kobina, 29 Dec 2026: "the banking hall look toy-ish with unrealistic seating and teller counters"): cash machines by the door, sofas to wait
//! in, desks and a glass office, one line that turns back on itself before the tellers, and a POP ceiling: a border dropped round the walls and a raft in the
//! middle, warm LED strips hidden behind their edges. Laid out from the door: `x` to the right of who walks in, `t` how far in; everything from the hall's own
//! size, so another bank is another ring. Its lamps (`lamps`) go into the light that is baked, none is live.
use super::*;

/// the hall, from its ring and its door: a middle, the way in, how far it runs left, right and in (to the walls' faces)
#[derive(Clone, Copy)]
pub struct Hall { o: P, i: [f32; 2], x0: f32, x1: f32, t1: f32 }
/// which way a thing's front looks
#[derive(Clone, Copy)]
enum Way { Door, Right, Left }
/// the ceiling's levels over the floor: the border's underside, the raft's, the box over the counter, and the wall face's half
const BORDER: f32 = 2.96; const RAFT: f32 = 3.06; const BOX: f32 = 2.62; const FACE: f32 = 0.125;
/// how wide the border is; from the wall to the front of the counter; how deep the box over it
const BAND: f32 = 1.0; const TELLERS: f32 = 3.5; const HOOD: f32 = 1.15;
const PLASTER: C = [236, 232, 224]; const SOFT: C = [226, 219, 206]; const INK: C = [44, 40, 40]; const LED: C = [255, 214, 158]; const COOL: C = [255, 244, 226]; const BRUSHED: C = [172, 174, 178]; const BRASS: C = [184, 156, 108]; const TEAK: C = [112, 76, 50]; const STONE: C = [226, 221, 212];
/// signs of its own (tools/mall/boards.page.ts): the counters' from 1200, the hall's from 1210
/// how many cash machines, and how wide a place each has
const MACHINE_N: usize = 3; const MACHINE_W: f32 = 1.12;
const COUNTER: f32 = 1200.0; const SERVICE: f32 = 1210.0; const LINE: f32 = 1211.0; const MANAGER: f32 = 1212.0; const SERVING: f32 = 1213.0; const MACHINES: f32 = 1214.0; const SCREEN: f32 = 1215.0;

/// how a teller's place is dressed: its sign over it, the panel in its front, how far behind it the chair stands
struct Place { sign: f32, panel: C, chair: f32 }
impl Hall {
    pub fn of(u: &Unit) -> Hall {
        let (a, _, d, out, _) = u.edge(u.door.max(0) as usize); let gap = u.doorway(); let t = (gap.0 + gap.1) * 0.5; let door = [a[0] + d[0] * t, a[1] + d[1] * t]; let i = [-out[0], -out[1]];
        let (mut x0, mut x1, mut t1) = (f32::MAX, f32::MIN, 0.0f32); for p in &u.ring { let q = [p[0] - door[0], p[1] - door[1]]; let x = q[0] * i[1] - q[1] * i[0]; x0 = x0.min(x); x1 = x1.max(x); t1 = t1.max(q[0] * i[0] + q[1] * i[1]); }
        Hall { o: [door[0], door[1], u.z], i, x0: x0 + FACE, x1: x1 - FACE, t1: t1 - FACE }
    }
    fn p(&self, x: f32, t: f32, z: f32) -> P { [self.o[0] + self.i[1] * x + self.i[0] * t, self.o[1] - self.i[0] * x + self.i[1] * t, self.o[2] + z] }
    fn s(&self, x: f32, t: f32, w: Way) -> Spot {
        let i = self.i; let v = match w { Way::Door => [-i[0], -i[1]], Way::Right => [i[1], -i[0]], Way::Left => [-i[1], i[0]] };
        Spot { o: self.p(x, t, 0.0), d: [v[1], -v[0]] }
    }
    fn mid(&self) -> f32 { (self.x0 + self.x1) * 0.5 }
    /// the tray inside the border: left, right, from, to
    fn tray(&self) -> [f32; 4] { [self.x0 + BAND, self.x1 - BAND, BAND, self.t1 - TELLERS - 0.35] }
    /// the raft in it
    fn raft(&self) -> [f32; 4] { let q = self.tray(); let e = ((q[1] - q[0]) * 0.23).min(2.2); [q[0] + e, q[1] - e, q[2] + e, q[3] - e] }
}

/// its lamps for the bake: east, north, up, and 0 a downlight, 1 a length of the hidden strip, which lights the slab over it, 2 the lamp over a cash machine
pub fn lamps(u: &Unit) -> Vec<f32> {
    let h = Hall::of(u); let mut v = Vec::new(); let mut add = |x: f32, t: f32, z: f32, k: f32| { let p = h.p(x, t, z); v.extend([p[0], p[1], p[2], k]); };
    let (r, q) = (h.raft(), h.tray());
    for i in 0..4 { let t = r[2] + (r[3] - r[2]) * (i as f32 + 0.5) / 4.0; for e in [0.24f32, 0.76] { add(r[0] + (r[1] - r[0]) * e, t, RAFT - 0.03, 0.0); } }
    for i in 0..5 { let t = 0.9 + (h.t1 - TELLERS - 1.4) * i as f32 / 4.0; for x in [h.x0 + BAND * 0.5, h.x1 - BAND * 0.5] { add(x, t, BORDER - 0.03, 0.0); } }
    for i in 0..5 { let x = h.x0 + (h.x1 - h.x0) * (i as f32 + 0.5) / 5.0; add(x, h.t1 - TELLERS + 0.1, BOX - 0.03, 0.0); if i % 2 == 0 { add(x, h.t1 - 1.1, BORDER - 0.03, 0.0); } }
    for i in 0..5 { let t = q[2] + (q[3] - q[2]) * (i as f32 + 0.5) / 5.0; for x in [q[0] + 0.1, q[1] - 0.1] { add(x, t, 3.12, 1.0); } }
    for i in 0..3 { let x = q[0] + (q[1] - q[0]) * (i as f32 + 0.5) / 3.0; for t in [q[2] + 0.1, q[3] - 0.1] { add(x, t, 3.12, 1.0); } }
    for i in 0..MACHINE_N { add(h.x1 - 0.62, 1.35 + 0.1 + MACHINE_W * (i as f32 + 0.5), 2.08, 2.0); }
    v
}

/// a flat piece seen from below, `q`: left, right, from, to
fn under(m: &mut Mesh, h: &Hall, q: [f32; 4], z: f32, c: C, f: u8) { m.quad([h.p(q[0], q[2], z), h.p(q[0], q[3], z), h.p(q[1], q[3], z), h.p(q[1], q[2], z)], c, f); }
/// the four upright sides of a rectangle, seen from without, or from within
fn sides(m: &mut Mesh, h: &Hall, q: [f32; 4], z0: f32, z1: f32, within: bool, c: C, f: u8) {
    let r = [[q[0], q[2]], [q[0], q[3]], [q[1], q[3]], [q[1], q[2]]];
    for i in 0..4 { let (a, b) = (r[i], r[(i + 1) % 4]); let (a, b) = if within { (a, b) } else { (b, a) }; m.quad([h.p(a[0], a[1], z0), h.p(b[0], b[1], z0), h.p(b[0], b[1], z1), h.p(a[0], a[1], z1)], c, f); }
}
/// what a hidden strip throws on the slab: from a rectangle's edge out (or in), bright at the edge and gone at `reach`
fn wash(m: &mut Mesh, h: &Hall, q: [f32; 4], reach: f32, z: f32) {
    let step = [(0.0f32, 255u8), (0.18, 206), (0.42, 142), (0.7, 74), (1.0, 0)]; // (its strength is squared off by the eye's own curve: material.ts WASH)
    let ring = |e: f32| [[q[0] - e, q[2] - e], [q[0] - e, q[3] + e], [q[1] + e, q[3] + e], [q[1] + e, q[2] - e]];
    for w in step.windows(2) { let (a, b) = (ring(w[0].0 * reach), ring(w[1].0 * reach)); for i in 0..4 { let j = (i + 1) % 4;
        let v = [(a[i], w[0].1), (a[j], w[0].1), (b[j], w[1].1), (b[i], w[1].1)]; let v = if reach < 0.0 { v } else { [v[1], v[0], v[3], v[2]] };
        let k = v.map(|(p, c)| m.vert(h.p(p[0], p[1], z), [0.0, 0.0, -1.0], [c, 0, 0], WASH)); m.idx.extend([k[0], k[1], k[2], k[0], k[2], k[3]]);
    } }
}
fn downlight(m: &mut Mesh, h: &Hall, x: f32, t: f32, z: f32) { crate::disc(m, h.p(x, t, z - 0.003), 0.066, WHITE, SATIN, 0.0); crate::disc(m, h.p(x, t, z - 0.006), 0.046, COOL, LAMP, 0.0); }

impl Kit<'_> {
    /// the ceiling: plaster of Paris on boards, in three levels
    fn pop(&mut self, h: &Hall) {
        let (q, r, m) = (h.tray(), h.raft(), &mut self.m); let (x0, x1, t1) = (h.x0, h.x1, h.t1); let lip = 0.09; let back = [q[0] - 0.16, q[1] + 0.16, q[2] - 0.16, q[3] + 0.16];
        // the border, its inner edge turned up to hide the strip that lies behind it
        for e in [[x0, x1, 0.12, q[2]], [x0, x1, q[3], t1], [x0, q[0], q[2], q[3]], [q[1], x1, q[2], q[3]]] { under(m, h, e, BORDER, PLASTER, PAINT); }
        sides(m, h, q, BORDER, BORDER + lip, true, PLASTER, PAINT); sides(m, h, back, BORDER + lip, ROOM, true, SOFT, PAINT);
        // (a step in the plaster beside the edge, as it is run with a template)
        for e in [[q[0] - 0.10, q[0] - 0.07, q[2] - 0.10, q[3] + 0.10], [q[1] + 0.07, q[1] + 0.10, q[2] - 0.10, q[3] + 0.10], [q[0] - 0.07, q[1] + 0.07, q[2] - 0.10, q[2] - 0.07], [q[0] - 0.07, q[1] + 0.07, q[3] + 0.07, q[3] + 0.10]] { under(m, h, e, BORDER - 0.002, [150, 146, 138], PAINT); }
        wash(m, h, back, -1.3, ROOM - 0.004);
        // the raft: hung under the slab, a line of light let into it, and one hidden on its back that lights the slab round it
        under(m, h, r, RAFT, PLASTER, PAINT); sides(m, h, r, RAFT, RAFT + 0.1, false, PLASTER, PAINT);
        { let e = [r[0] + 0.02, r[1] - 0.02, r[2] + 0.02, r[3] - 0.02]; wash(m, h, e, 0.85, ROOM - 0.006); wash(m, h, e, -1.3, ROOM - 0.006); }
        let (e, w) = (0.42, 0.035); let n = [r[0] + e, r[1] - e, r[2] + e, r[3] - e];
        for g in [[n[0], n[0] + w, n[2], n[3]], [n[1] - w, n[1], n[2], n[3]], [n[0] + w, n[1] - w, n[2], n[2] + w], [n[0] + w, n[1] - w, n[3] - w, n[3]]] { under(m, h, g, RAFT - 0.002, LED, LAMP); }
        for i in 0..6 { let t = r[2] + (r[3] - r[2]) * (i as f32 + 0.5) / 6.0; for k in [0.3f32, 0.7] { downlight(m, h, r[0] + (r[1] - r[0]) * k, t, RAFT); } }
        // the border's own downlights, and the cooling between them
        let far = t1 - TELLERS - 0.6; let n = ((far - 0.6) / 1.45) as usize;
        for i in 0..=n { let t = 0.6 + (far - 0.6) * i as f32 / n as f32; for x in [x0 + BAND * 0.5, x1 - BAND * 0.5] { if i % 4 != 2 { downlight(m, h, x, t, BORDER); } } }
        for i in 0..=n { let t = 0.6 + (far - 0.6) * i as f32 / n as f32; if i % 4 == 2 { for x in [x0 + BAND * 0.5, x1 - BAND * 0.5] { self.cassette(&h.s(x, t, Way::Door), BORDER); } } }
        // the box over the counter: a line of light along its foot, lamps under it, and the hall's far side beyond
        let (b0, b1) = (t1 - TELLERS - 0.3, t1 - TELLERS - 0.3 + HOOD); let m = &mut self.m;
        under(m, h, [x0, x1, b0, b1], BOX, PLASTER, PAINT);
        m.quad([h.p(x0, b0, BOX), h.p(x1, b0, BOX), h.p(x1, b0, BORDER), h.p(x0, b0, BORDER)], self.u.accent, SATIN); m.quad([h.p(x1, b1, BOX), h.p(x0, b1, BOX), h.p(x0, b1, BORDER), h.p(x1, b1, BORDER)], PLASTER, PAINT);
        under(m, h, [x0, x1, b0 + 0.05, b0 + 0.085], BOX - 0.002, LED, LAMP);
        for i in 0..8 { downlight(m, h, x0 + (x1 - x0) * (i as f32 + 0.5) / 8.0, b0 + 0.55, BOX); if i % 2 == 0 { downlight(m, h, x0 + (x1 - x0) * (i as f32 + 1.0) / 8.0, t1 - 1.0, BORDER); } }
    }
    /// a post of the line, the one there is (his word: ours, polished): a weighted foot, a slim tube, a head the belt runs out of
    fn post(&mut self, s: &Spot) {
        let c = s.at(0.0, 0.0, 0.0); let turned = |m: &mut Mesh, prof: &[(f32, f32)], n: usize, col: C, f: u8| { let r: Vec<Vec<P>> = prof.iter().map(|q| fit::ring([c[0], c[1], c[2] + q.0], q.1, q.1, n, 0.0, 0.0)).collect(); fit::skin(m, &r, col, f); };
        let m = &mut self.m;
        turned(m, &[(0.062, 0.031), (0.05, 0.036), (0.043, 0.06), (0.034, 0.112), (0.022, 0.152), (0.012, 0.166), (0.0, 0.168)], 24, BRUSHED, CHROME);
        turned(m, &[(0.872, 0.0315), (0.06, 0.0315)], 14, BRUSHED, CHROME);
        turned(m, &[(0.886, 0.037), (0.884, 0.0385), (0.872, 0.0385), (0.870, 0.037)], 14, BRASS, CHROME);
        turned(m, &[(0.985, 0.036), (0.982, 0.0385), (0.888, 0.0385), (0.886, 0.036)], 14, [26, 26, 28], SATIN);
        turned(m, &[(1.004, 0.003), (1.002, 0.018), (0.995, 0.032), (0.987, 0.037), (0.985, 0.036)], 14, BRUSHED, CHROME);
    }
    /// its belt to the next one: 48 mm of webbing with a bound edge, and the clip it ends in
    fn belt(&mut self, h: &Hall, a: [f32; 2], b: [f32; 2]) {
        let l = (b[0] - a[0]).hypot(b[1] - a[1]); let (p, q) = (h.p(a[0], a[1], 0.0), h.p(b[0], b[1], 0.0)); let d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; let s = Spot { o: [(p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5, p[2]], d }; let c = self.u.accent;
        self.b(&s, 0.0, 0.0, 0.912, l - 0.09, 0.0016, 0.048, c, CLOTH); for z in [0.9125f32, 0.9555] { self.b(&s, 0.0, 0.0, z, l - 0.09, 0.0026, 0.004, c.map(|v| (v as f32 * 0.6) as u8), CLOTH); }
        for e in [-1.0f32, 1.0] { self.b(&s, e * (l * 0.5 - 0.046), 0.0, 0.906, 0.018, 0.011, 0.06, [30, 30, 32], SATIN); }
        self.f.stop(&s, 0.0, 0.0, l, 0.1);
    }
    /// the line: `n` turns, in at the right of its front and out at its back
    fn line(&mut self, h: &Hall, x: [f32; 2], t: f32, lanes: usize) {
        let (cols, gap) = (4usize, 1.02); let at = |i: usize, j: usize| [x[0] + (x[1] - x[0]) * i as f32 / (cols - 1) as f32, t + gap * j as f32];
        for j in 0..=lanes { for i in 0..cols { let p = at(i, j); self.post(&h.s(p[0], p[1], Way::Door)); if i + 1 < cols && i != if j % 2 == 0 { cols - 2 } else { 0 } { self.belt(h, p, at(i + 1, j)); } if j < lanes && (i == 0 || i == cols - 1) { self.belt(h, p, at(i, j + 1)); } } }
        // (what it is, on a post at its mouth)
        let p = at(cols - 1, 0); let s = h.s(p[0], p[1], Way::Door); self.b(&s, 0.0, 0.0, 1.0, 0.014, 0.014, 0.1, BRUSHED, CHROME); self.b(&s, 0.0, 0.0, 1.09, 0.44, 0.014, 0.115, INK, SATIN); self.sign(&s, 0.0, 0.0085, 1.1475, 0.42, 0.105, LINE);
    }
    /// one teller's place in the counter, `w` wide; `open`: somebody is meant to be there
    fn place(&mut self, s: &Spot, w: f32, open: bool, l: Place) {
        let a = l.panel;
        // the front: a dark foot, timber, a panel let into it with a line of brass (flat: its sides caught the light and broke into dots), a stone top that hangs over with a strip under it
        self.b(s, 0.0, -0.02, 0.0, w, 0.44, 0.1, [28, 27, 28], SATIN); self.b(s, 0.0, 0.0, 0.1, w, 0.5, 0.93, TEAK, WOOD); self.b(s, 0.0, 0.253, 0.2, w - 0.34, 0.012, 0.66, a, SATIN);
        for (x, z, ww, hh) in [(0.0, 0.182, w - 0.304, 0.018), (0.0, 0.86, w - 0.304, 0.018), (0.5 * (w - 0.322), 0.2, 0.018, 0.66), (-0.5 * (w - 0.322), 0.2, 0.018, 0.66f32)] { let (l, r) = (x - ww * 0.5, x + ww * 0.5); self.m.quad([s.at(r, 0.264, z), s.at(l, 0.264, z), s.at(l, 0.264, z + hh), s.at(r, 0.264, z + hh)], BRASS, CHROME); }
        self.b(s, 0.0, 0.272, 1.012, w, 0.02, 0.012, LED, LAMP); self.b(s, 0.0, 0.03, 1.03, w, 0.68, 0.04, STONE, MARBLED); self.b(s, 0.0, 0.372, 1.0, w, 0.012, 0.074, STONE, GLOSS);
        // the glass, in a steel frame: a slot to pass things under, a ring to speak through
        let (z0, z1, g) = (1.07, 1.86, 0.03); let e = w * 0.5; let sl = 0.2;
        for x in [-e, e] { self.b(s, x, g, z0, 0.035, 0.045, z1 - z0, BRUSHED, CHROME); } self.b(s, 0.0, g, z1, w + 0.035, 0.045, 0.04, BRUSHED, CHROME); self.b(s, 0.0, g, z0, w, 0.03, 0.012, BRUSHED, CHROME);
        let q = |x0: f32, x1: f32, z0: f32, z1: f32| [s.at(x0, g, z0), s.at(x1, g, z0), s.at(x1, g, z1), s.at(x0, g, z1)];
        self.pane(q(-e, e, 1.19, z1)); self.pane(q(-e, -sl, z0, 1.19)); self.pane(q(sl, e, z0, 1.19)); self.b(s, 0.0, g, 1.186, sl * 2.0, 0.018, 0.008, BRUSHED, CHROME);
        self.b(s, 0.0, 0.06, 1.0705, 0.36, 0.3, 0.004, [60, 61, 63], SATIN); for x in [-0.18f32, 0.18] { self.b(s, x, 0.06, 1.0705, 0.012, 0.3, 0.012, BRUSHED, CHROME); }
        let c: Vec<P> = (0..=17).map(|i| { let v = i as f32 / 16.0 * std::f32::consts::TAU; s.at(v.cos() * 0.075, g + 0.004, 1.5 + v.sin() * 0.075) }).collect(); wares::tube(&mut self.m, &c, &[0.008], 6, BRUSHED, CHROME);
        for i in -2..=2i32 { let half = (0.066f32.powi(2) - (i as f32 * 0.026).powi(2)).max(0.0).sqrt(); self.b(s, 0.0, g + 0.002, 1.5 + i as f32 * 0.026 - 0.0045, half * 2.0, 0.006, 0.009, BRUSHED, CHROME); }
        // a wing between this one and the next, for whoever minds being read; a pen on its cord
        self.b(s, e, 0.235, 1.07, 0.018, 0.29, 0.52, [222, 224, 224], SATIN); let p = [s.at(-0.45, 0.2, 1.072), s.at(-0.45, 0.2, 1.11)]; wares::tube(&mut self.m, &[p[1], p[0]], &[0.012, 0.022], 8, INK, SATIN); wares::tube(&mut self.m, &[s.at(-0.43, 0.215, 1.2), s.at(-0.45, 0.2, 1.1)], &[0.004], 6, a, GLOSS);
        // over it: which one it is, hung on the box
        let y = 0.313; self.b(s, 0.0, y - 0.012, BOX + 0.055, 0.96, 0.02, 0.25, INK, SATIN); self.sign(s, 0.0, y, BOX + 0.18, 0.92, 0.23, l.sign);
        // the other side
        self.b(s, 0.0, -0.55, 0.72, w, 0.62, 0.03, TEAK, WOOD); self.b(s, e - 0.24, -0.55, 0.0, 0.42, 0.56, 0.72, [92, 94, 98], SATIN); for z in [0.24f32, 0.48] { self.b(s, e - 0.24, -0.832, z, 0.42, 0.006, 0.006, [40, 41, 43], SATIN); }
        let st = self.st; let on = if open { 2 } else { 3 }; st.thing(&mut self.f, s, stock::MONITOR_OFFICE, -0.38, -0.46, 0.75, PI, 0.9, stock::shows(on)); self.own(home::KEYBOARD, s, -0.36, -0.68, 0.75, PI, 1.0); self.b(s, 0.42, -0.5, 0.75, 0.3, 0.26, 0.2, [58, 60, 64], SATIN); self.b(s, 0.42, -0.5, 0.952, 0.2, 0.012, 0.05, WHITE, PAINT);
        let (turn, off) = (PI + (self.r.f() - 0.5) * 0.9, self.r.f() * 0.2); self.own(home::CHAIR_TASK, s, off - 0.2, l.chair, 0.0, turn, 1.0);
        // (a blind down behind the glass where nobody serves)
        if !open { self.b(s, 0.0, -0.03, 1.2, w - 0.06, 0.012, 0.66, SOFT, SLATS); }
    }
    /// a chair to be seen in: a sled of steel tube, a seat and a back stuffed and covered
    fn guest(&mut self, s: &Spot, x: f32, y: f32, turn: f32, c: C) {
        let (sn, cs) = turn.sin_cos(); let s = Spot { o: s.at(x, y, 0.0), d: [s.d[0] * cs - s.d[1] * sn, s.d[1] * cs + s.d[0] * sn] };
        for e in [-0.245f32, 0.245] { wares::tube(&mut self.m, &[s.at(e, -0.27, 0.86), s.at(e, -0.215, 0.45), s.at(e, 0.2, 0.44), s.at(e, 0.235, 0.41), s.at(e, 0.235, 0.05), s.at(e, 0.2, 0.013), s.at(e, -0.25, 0.013)], &[0.0125], 7, BRUSHED, CHROME); }
        self.b(&s, 0.0, -0.24, 0.0005, 0.49, 0.025, 0.025, BRUSHED, CHROME); puff(&mut self.m, &s, 0.0, 0.0, 0.42, 0.235, 0.235, 0.085, c);
        puff(&mut self.m, &s, 0.0, -0.245, 0.5, 0.235, 0.034, 0.4, c);
    }
    /// a desk with somebody's side against the wall and two chairs before it
    fn desk(&mut self, s: &Spot, w: f32, seat: C, guests: &[f32]) {
        self.b(s, 0.0, 0.0, 0.715, w, 0.76, 0.035, TEAK, WOOD); for e in [-1.0f32, 1.0] { self.b(s, e * (w * 0.5 - 0.03), 0.0, 0.0, 0.035, 0.7, 0.715, [58, 58, 60], SATIN); } self.b(s, 0.0, 0.24, 0.26, w - 0.1, 0.018, 0.455, TEAK, WOOD); self.b(s, 0.0, 0.254, 0.4, w - 0.1, 0.016, 0.014, BRASS, CHROME);
        let st = self.st; st.thing(&mut self.f, s, stock::MONITOR_OFFICE, w * 0.24, -0.08, 0.75, PI - 0.25, 1.0, stock::shows(2)); self.own(home::KEYBOARD, s, w * 0.2, -0.27, 0.75, PI, 1.0);
        // papers, a tray for them, a name on the edge
        self.b(s, -w * 0.3, -0.12, 0.75, 0.33, 0.25, 0.012, [44, 45, 48], SATIN); self.b(s, -w * 0.3, -0.12, 0.762, 0.21, 0.297, 0.018, [236, 235, 230], PAINT); self.b(s, -0.02, 0.05, 0.7505, 0.21, 0.297, 0.002, [240, 239, 235], PAINT); self.b(s, -w * 0.3, 0.3, 0.75, 0.24, 0.03, 0.055, BRASS, CHROME);
        let turn = PI + (self.r.f() - 0.5) * 0.7; self.own(home::CHAIR_TASK, s, 0.08, -0.78, 0.0, turn, 1.0); for x in guests { let t = PI + (self.r.f() - 0.5) * 0.5; self.guest(s, *x, 0.86, t, seat); self.f.stop(s, *x, 0.86, 0.5, 0.5); }
        self.f.stop(s, 0.0, 0.0, w, 0.76);
    }
    /// a framed poster on a wall's face
    fn framed(&mut self, s: &Spot, x: f32, w: f32, id: f32) { let h = w * 1.333; let up = 1.68; self.b(s, x, 0.022, up - h * 0.5 - 0.022, w + 0.044, 0.028, h + 0.044, INK, SATIN); self.sign(s, x, 0.038, up, w, h, id); }
}

pub fn fit(u: &Unit, st: &Stock, seed: u32) -> Fit {
    let h = Hall::of(u); let mut k = Kit::new(u, st, seed); let a = u.accent; let (x0, x1, t1) = (h.x0, h.x1, h.t1); let mid = h.mid(); let front = t1 - TELLERS;
    k.pop(&h);
    // ---- the long walls: a skirting, and panels planted on the plaster
    for (x, w) in [(x0, Way::Right), (x1, Way::Left)] {
        let l = front - 0.5; let n = (l / 1.5) as usize; let q = l / n as f32; let s = h.s(x, 0.3 + l * 0.5, w); k.b(&s, 0.0, 0.009, 0.0, l, 0.018, 0.12, INK, SATIN); k.b(&s, 0.0, 0.01, 0.98, l, 0.02, 0.035, TEAK, WOOD);
        for i in 0..n { let e = (i as f32 - (n - 1) as f32 * 0.5) * q; k.b(&s, e, 0.006, 0.2, q - 0.14, 0.012, 0.7, PLASTER, PAINT); k.b(&s, e, 0.006, 1.09, q - 0.14, 0.012, 1.68, PLASTER, PAINT); }
        let s = h.s(x, t1 - TELLERS * 0.5, w); k.b(&s, 0.0, 0.01, 0.0, TELLERS, 0.02, BORDER, SOFT, PAINT);
    }
    // ---- behind the tellers: timber, the bank's name on its colour, a door for the staff
    let s = h.s(mid, t1, Way::Door); let w = x1 - x0; k.b(&s, 0.0, 0.015, 0.0, w, 0.03, BORDER, TEAK, WOOD); k.b(&s, 0.0, 0.04, 2.14, 3.5, 0.03, 0.74, a, SATIN); k.b(&s, 0.0, 0.058, 2.128, 3.5, 0.012, 0.012, LED, LAMP); k.sign(&s, 0.0, 0.0565, 2.51, 2.6, 0.65, NAME);
    for e in [-1.0f32, 1.0] { k.b(&s, e * (w * 0.5 - 1.1), 0.21, 0.0, 1.5, 0.36, 1.1, [96, 98, 102], SATIN); for z in [0.36f32, 0.72] { k.b(&s, e * (w * 0.5 - 1.1), 0.392, z, 1.5, 0.004, 0.008, [40, 41, 43], SATIN); } k.framed(&Spot { o: s.at(0.0, 0.028, 0.35), d: s.d }, e * (w * 0.5 - 1.1), 0.7, if e > 0.0 { POSTER } else { POSTER_B }); }
    // ---- the counter, from wall to wall, a gate for the staff at its right end
    let gate = 0.95; let n = ((w - gate) / 1.75).round().max(2.0) as usize; let q = (w - gate) / n as f32;
    for i in 0..n { let s = h.s(x0 + q * (i as f32 + 0.5), front, Way::Door); let open = i + 2 < n; k.place(&s, q, open, Place { sign: COUNTER + if open { i.min(3) as f32 } else { 4.0 + (i & 1) as f32 }, panel: a, chair: -1.28 }); let p = s.at(0.0, 0.85, 0.0); if i + 2 < n { k.f.pays.push(p); } }
    { let s = h.s(x1 - gate * 0.5, front, Way::Door); k.b(&s, 0.0, 0.0, 0.0, gate, 0.05, 2.1, TEAK, WOOD); k.b(&s, 0.0, 0.0, 2.1, gate, 0.05, BOX - 2.1, TEAK, WOOD); for (x, w, z, hh) in [(-0.41, 0.02, 0.0, 2.1), (0.41, 0.02, 0.0, 2.1), (0.0, 0.84, 2.08, 0.02f32)] { k.b(&s, x, 0.0, z, w, 0.06, hh, INK, SATIN); } wares::tube(&mut k.m, &[s.at(0.3, 0.075, 1.25), s.at(0.3, 0.075, 0.85)], &[0.011], 8, BRUSHED, CHROME); for z in [0.88f32, 1.22] { k.b(&s, 0.3, 0.05, z, 0.014, 0.05, 0.014, BRUSHED, CHROME); } }
    { let s = h.s(mid, front, Way::Door); k.f.stop(&s, 0.0, 0.0, w, 0.7); }
    // ---- the line before them, and what number it has come to
    let tail = front - 1.35 - 2.04; k.line(&h, [mid - 2.5, mid + 2.5], tail, 2);
    // ---- the cash machines, let into a wall of their own by the door, one kind only
    {
        let (n, step) = (MACHINE_N, MACHINE_W); let l = n as f32 * step + 0.2; let s = h.s(x1, 1.35 + l * 0.5, Way::Left); let d = 0.14;
        k.b(&s, 0.0, d * 0.5, 0.0, l, d, 2.62, a, SATIN); k.b(&s, 0.0, d * 0.5 + 0.2, 2.12, l, d + 0.4, 0.5, INK, SATIN); k.b(&s, 0.0, d + 0.36, 2.114, l - 0.1, 0.035, 0.008, LED, LAMP); k.sign(&s, 0.0, 0.5425, 2.37, 1.7, 0.425, MACHINES);
        for i in 0..=n { let x = (i as f32 - n as f32 * 0.5) * step; k.b(&s, x, d + 0.23, 0.0, 0.045, 0.46, 2.12, INK, SATIN); }
        for i in 0..n { let x = (i as f32 - (n - 1) as f32 * 0.5) * step; k.own(home::ATM, &s, x, d + 0.2125, 0.0, 0.0, 1.0); k.b(&s, x, d + 0.17, 1.541, step - 0.045, 0.34, 0.58, [70, 26, 34], SATIN); k.b(&s, x, d + 0.02, 0.0, step - 0.045, 0.04, 1.541, INK, SATIN); k.sign(&s, x + 0.086, d + 0.2125 - 0.0913 + 0.004, 1.104, 0.336, 0.286, SCREEN); k.f.stop(&s, x, d + 0.2, 0.7, 0.45); }
        k.f.stop(&s, 0.0, d * 0.5, l, d);
    }
    // ---- to wait in: two sofas over a rug, a low table between them, posters on the wall; water beside them
    let seat = dye([58, 62, 70], 0); let panel = { let l = front - 0.5; l / (l / 1.5).floor() }; let t0 = 0.3 + panel * 2.0; // (between two of the wall's panels: a poster in the middle of each)
    {
        let s = h.s(x0, t0, Way::Right); k.b(&s, 0.0, 1.66, 0.0, 2.9, 2.5, 0.01, [92, 34, 42], CARPET); k.b(&s, 0.0, 1.66, 0.0, 3.0, 2.6, 0.007, [54, 42, 40], CARPET);
        st.thing(&mut k.f, &s, stock::SOFA, 0.0, 0.5, 0.0, 0.0, 1.0, [104, 34, 44]); k.f.stop(&s, 0.0, 0.5, 2.0, 0.84); st.thing(&mut k.f, &s, stock::SOFA, 0.0, 2.72, 0.0, PI, 1.0, [104, 34, 44]); k.f.stop(&s, 0.0, 2.72, 2.0, 0.84);
        st.thing(&mut k.f, &s, stock::LOUNGE, 0.0, 1.6, 0.0, 0.0, 0.95, stock::BARE); k.f.stop(&s, 0.0, 1.6, 0.78, 0.78);
        for (x, id) in [(-0.5f32, POSTER), (0.5, POSTER_B)] { k.framed(&s, x * panel, 0.84, id); }
        let y = 0.27; k.own(home::COOLER, &s, -1.75, y, 0.0, 0.0, 1.0); k.f.stop(&s, -1.75, y, 0.42, 0.47); for (x, y) in [(-2.16f32, 0.2f32), (-2.46, 0.22)] { k.own(home::BOTTLE, &s, x, y, 0.0, x * 7.0, 1.0); }
        // (the full one stands on its neck: turned over about the way it faces)
        k.flip(home::BOTTLE, &s, -1.75, y - 0.02, 1.215 + 0.38);
    }
    // ---- a table to stand and write at, slips in their holders
    {
        let s = h.s(mid + 0.1, 7.4, Way::Door); k.b(&s, 0.0, 0.0, 1.04, 1.7, 0.62, 0.035, STONE, MARBLED); k.b(&s, 0.0, 0.0, 0.12, 1.3, 0.3, 0.92, TEAK, WOOD); k.b(&s, 0.0, 0.0, 0.0, 1.2, 0.24, 0.12, INK, SATIN); k.b(&s, 0.0, 0.0, 1.026, 1.62, 0.54, 0.012, LED, LAMP); k.f.stop(&s, 0.0, 0.0, 1.7, 0.62);
        for i in 0..4 { let x = (i as f32 - 1.5) * 0.36; k.b(&s, x, 0.0, 1.075, 0.13, 0.05, 0.13, [70, 72, 76], SATIN); for e in [-1.0f32, 1.0] { k.b(&s, x, e * 0.029, 1.085, 0.105, 0.006, 0.145, [240, 238, 232], PAINT); } for e in [-1.0f32, 1.0] { k.b(&s, x + 0.12, e * 0.17, 1.0755, 0.105, 0.15, 0.002, [240, 238, 232], PAINT); } }
    }
    // ---- two desks for whatever the counter will not do, and what they are for over them
    let d0 = t0 + 3.1; let room = tail - 0.4 - d0; let step = (room / 2.0).min(2.05);
    for i in 0..2 { let s = h.s(x0 + 1.32, d0 + step * (i as f32 + 0.5), Way::Right); k.desk(&s, 1.5, seat, &[-0.36, 0.36]); }
    { let s = h.s(x0, d0 + step, Way::Right); k.b(&s, 0.0, 0.03, 2.0, 1.6, 0.04, 0.42, INK, SATIN); k.sign(&s, 0.0, 0.0525, 2.21, 1.5, 0.375, SERVICE); k.b(&s, 0.0, 0.9, 0.0, 0.03, 1.72, 1.3, [120, 124, 128], SATIN); k.b(&s, 0.0, 0.9, 1.3, 0.036, 1.72, 0.02, BRUSHED, CHROME); }
    // ---- the manager, behind glass
    {
        let (g0, g1, gx, top) = (d0 - 0.2, d0 + step * 2.0 - 0.1, x1 - 3.0, 2.5); let frame = [52, 53, 56];
        let run = |k: &mut Kit, s: &Spot, l: f32, door: Option<f32>| {
            let n = (l / 1.0).round().max(1.0) as usize; let q = l / n as f32; k.b(s, 0.0, 0.0, top, l + 0.05, 0.06, 0.06, frame, SATIN);
            for i in 0..=n { k.b(s, (i as f32 - n as f32 * 0.5) * q, 0.0, 0.0, 0.045, 0.055, top, frame, SATIN); }
            for i in 0..n { let x = (i as f32 - (n - 1) as f32 * 0.5) * q; if door == Some(i as f32) { continue; } let v = q * 0.5; k.b(s, x, 0.0, 0.0, q, 0.05, 0.08, frame, SATIN); k.pane([s.at(x - v, 0.0, 0.08), s.at(x + v, 0.0, 0.08), s.at(x + v, 0.0, top), s.at(x - v, 0.0, top)]); for z in [1.04f32, 1.10] { k.b(s, x, 0.0, z, q - 0.05, 0.004, 0.016, [214, 216, 214], SATIN); } k.f.stop(s, x, 0.0, q, 0.08); }
        };
        let s = h.s(gx, (g0 + g1) * 0.5, Way::Left); run(&mut k, &s, g1 - g0, Some(0.0));
        for t in [g0, g1] { let s = h.s((gx + x1) * 0.5, t, Way::Door); run(&mut k, &s, x1 - gx, None); }
        k.b(&s, 0.0, 0.06, top - 0.32, 1.3, 0.03, 0.3, INK, SATIN); k.sign(&s, 0.0, 0.0765, top - 0.17, 1.12, 0.28, MANAGER);
        // (its door, left open)
        { let n = ((g1 - g0) / 1.0).round().max(1.0); let q = (g1 - g0) / n; let e = s.at(-(g1 - g0) * 0.5 + 0.03, 0.0, 0.0); let (sn, cs) = 1.2f32.sin_cos(); let l = Spot { o: e, d: [s.d[0] * cs + s.d[1] * sn, s.d[1] * cs - s.d[0] * sn] }; let w = q - 0.07; for x in [0.03, w - 0.03] { k.b(&l, x, 0.0, 0.01, 0.05, 0.035, top - 0.02, frame, SATIN); } for z in [0.01f32, top - 0.07] { k.b(&l, w * 0.5, 0.0, z, w - 0.1, 0.035, 0.06, frame, SATIN); } k.pane([l.at(0.05, 0.0, 0.07), l.at(w - 0.05, 0.0, 0.07), l.at(w - 0.05, 0.0, top - 0.07), l.at(0.05, 0.0, top - 0.07)]); wares::tube(&mut k.m, &[l.at(w - 0.03, 0.045, 1.35), l.at(w - 0.03, 0.045, 0.85)], &[0.011], 8, BRUSHED, CHROME); }
        let c = h.s(x1 - 1.05, (g0 + g1) * 0.5 + 0.2, Way::Left); k.b(&c, 0.0, 0.25, 0.0, 2.8, 2.2, 0.01, [58, 60, 66], CARPET); k.desk(&c, 1.7, dye([104, 34, 44], 0), &[-0.4, 0.4]); let c = h.s(x1, (g0 + g1) * 0.5 + 0.2, Way::Left); k.framed(&c, 0.0, 0.74, POSTER);
    }
    // ---- which number they are serving, on a screen by the line
    { let s = h.s(x1, front - 1.6, Way::Left); k.b(&s, 0.0, 0.04, 1.62, 1.3, 0.05, 0.42, [16, 16, 18], GLOSS); k.sign(&s, 0.0, 0.0665, 1.83, 1.24, 0.31, SERVING); }
    let mut f = k.f; f.room = k.m; f
}

/// the bureau's long back wall: where it starts, its way along, its length
fn behind(u: &Unit) -> ([f32; 2], [f32; 2], f32) { let i = (0..u.ring.len()).filter(|&i| u.kinds[i] != 2).max_by(|&a, &b| u.edge(a).4.total_cmp(&u.edge(b).4)).unwrap_or(0); let (p, _, d, _, l) = u.edge(i); (p, d, l) }
/// its lamps, let into the ceiling on both sides of the box that hangs over the counter (the shops' own row would lie inside that)
pub fn bureau_lamps(u: &Unit) -> Vec<f32> {
    let (p, d, l) = behind(u); let n = (l / 1.7).round().max(2.0) as usize;
    [0.72f32, 2.3].iter().flat_map(|&y| (0..n).flat_map(move |i| { let x = l * (i as f32 + 0.5) / n as f32; [p[0] + d[0] * x - d[1] * y, p[1] + d[1] * x + d[0] * y, u.z + ROOM] })).collect()
}

/// The bureau that changes money (30 Dec 2026, Kobina: "the cedi later has stand-ins"): the bank's own counter across the back of a room three metres deep, the day's rates on the
/// wall behind the glass, a cash machine at one end of the customers' side and two chairs at the other. Laid out from its back wall, `x` along it, `y` out to the door
pub fn forex(u: &Unit, st: &Stock, seed: u32) -> Fit {
    let mut k = Kit::new(u, st, seed); let a = u.accent; const RATES: f32 = 1220.0; const GREEN: C = [16, 74, 42]; const FRONT: f32 = 1.42;
    let (p, d, l) = behind(u); let into = [-d[1], d[0]];
    for q in bureau_lamps(u).chunks_exact(3) { let q = [q[0], q[1], q[2] - 0.006]; crate::disc(&mut k.m, q, 0.105, [206, 206, 204], METAL, 0.0); crate::disc(&mut k.m, [q[0], q[1], q[2] - 0.004], 0.084, LED, LAMP, 0.0); }
    let o = [p[0] + d[0] * l * 0.5 + into[0] * FACE, p[1] + d[1] * l * 0.5 + into[1] * FACE, u.z]; let w = l - 2.0 * FACE;
    let to = |x: f32, y: f32, v: [f32; 2]| Spot { o: [o[0] + d[0] * x + into[0] * y, o[1] + d[1] * x + into[1] * y, o[2]], d: [v[1], -v[0]] }; let left = [-d[0], -d[1]];
    // ---- the wall behind them: timber, the rates over the counter's glass, a lamp along their top; its other walls painted, with a skirting
    let s = to(0.0, 0.0, into); k.b(&s, 0.0, 0.012, 0.0, w, 0.024, ROOM - 0.01, GREEN, PAINT); k.b(&s, 0.0, 0.02, 0.0, w, 0.04, 1.02, TEAK, WOOD); k.b(&s, 0.0, 0.03, 1.02, w, 0.06, 0.03, BRASS, SATIN);
    let m = 1.5 - w * 0.5 + 0.45; /* (behind the two that serve) */ k.b(&s, m, 0.045, 1.17, 2.96, 0.06, 1.5, INK, SATIN); k.sign(&s, m, 0.0765, 1.92, 2.88, 1.44, RATES); k.b(&s, m, 0.09, 2.69, 2.96, 0.05, 0.02, LED, LAMP);
    for e in [-1.0f32, 1.0] { let x = e * (w * 0.5 - 1.0); if e < 0.0 { k.framed(&to(m + 2.1, 0.024, into), 0.0, 0.78, POSTER); } else { k.b(&s, x, 0.21, 0.0, 1.4, 0.36, 1.1, [96, 98, 102], SATIN); for z in [0.36f32, 0.72] { k.b(&s, x, 0.392, z, 1.4, 0.004, 0.008, [40, 41, 43], SATIN); } } }
    // ---- the counter from wall to wall: two that serve, one that does not, and a gate for the staff
    let gate = 0.92; let q = (w - gate) / 3.0; let mid = to(0.0, FRONT, into);
    for i in 0..3 { let s = to((q - w) * 0.5 + q * i as f32, FRONT, into); k.place(&s, q, i < 2, Place { sign: RATES + 1.0 + i as f32, panel: GREEN, chair: -1.04 }); if i < 2 { let p = s.at(0.0, 0.85, 0.0); k.f.pays.push(p); } }
    { let s = to((w - gate) * 0.5, FRONT, into); k.b(&s, 0.0, 0.0, 0.0, gate, 0.05, 2.1, TEAK, WOOD); k.b(&s, 0.0, 0.0, 2.1, gate, 0.05, BOX - 2.1, TEAK, WOOD); for (x, w, z, hh) in [(-0.4, 0.02, 0.0, 2.1), (0.4, 0.02, 0.0, 2.1), (0.0, 0.82, 2.08, 0.02f32)] { k.b(&s, x, 0.0, z, w, 0.06, hh, INK, SATIN); } wares::tube(&mut k.m, &[s.at(-0.3, 0.075, 1.25), s.at(-0.3, 0.075, 0.85)], &[0.011], 8, BRUSHED, CHROME); for z in [0.88f32, 1.22] { k.b(&s, -0.3, 0.05, z, 0.014, 0.05, 0.014, BRUSHED, CHROME); } }
    k.f.stop(&mid, 0.0, 0.0, w, 0.7);
    // ---- the box over it, its colour outside and a line of light along its foot
    k.b(&mid, 0.0, 0.03, BOX, w, 0.52, ROOM - BOX - 0.01, GREEN, SATIN); k.b(&mid, 0.0, 0.294, BOX + 0.02, w, 0.008, 0.018, a, SATIN); k.b(&mid, 0.0, 0.2, BOX - 0.006, w, 0.035, 0.008, LED, LAMP);
    // ---- the customers' side: the cash machine against the end the door is further from, in a surround of its own; two chairs and a notice at the other
    let door = (k.door[0] - o[0]) * d[0] + (k.door[1] - o[1]) * d[1]; let e = if door > 0.0 { -1.0f32 } else { 1.0 }; let y = FRONT + 0.37 + 0.72; let way = |e: f32| if e > 0.0 { left } else { d };
    {
        let s = to(e * w * 0.5, y, way(e)); let (l, dp) = (1.12, 0.14); k.b(&s, 0.0, dp * 0.5, 0.0, l, dp, 2.62, GREEN, SATIN); k.b(&s, 0.0, dp * 0.5 + 0.2, 2.12, l, dp + 0.4, 0.5, INK, SATIN); k.b(&s, 0.0, dp + 0.36, 2.114, l - 0.1, 0.035, 0.008, LED, LAMP); k.sign(&s, 0.0, 0.5425, 2.37, 1.04, 0.26, MACHINES);
        for x in [-0.5f32, 0.5] { k.b(&s, x * l, dp + 0.23, 0.0, 0.045, 0.46, 2.12, INK, SATIN); }
        k.own(home::ATM, &s, 0.0, dp + 0.2125, 0.0, 0.0, 1.0); k.b(&s, 0.0, dp + 0.17, 1.541, l - 0.045, 0.34, 0.58, [70, 26, 34], SATIN); k.b(&s, 0.0, dp + 0.02, 0.0, l - 0.045, 0.04, 1.541, INK, SATIN); k.sign(&s, 0.086, dp + 0.2125 - 0.0913 + 0.004, 1.104, 0.336, 0.286, SCREEN); k.f.stop(&s, 0.0, dp + 0.1, l, 0.55);
    }
    { let s = to(-e * w * 0.5, y, way(-e)); k.b(&s, 0.0, 0.012, 0.0, 1.5, 0.024, ROOM - 0.01, SOFT, PAINT); for x in [-0.3f32, 0.3] { k.guest(&s, x, 0.36, 0.0, dye(GREEN, 0)); k.f.stop(&s, x, 0.36, 0.5, 0.5); } }
    let mut f = k.f; f.room = k.m; f
}

impl Kit<'_> {
    /// an outside model stood on its head, `z` where its foot now is
    fn flip(&mut self, g: usize, s: &Spot, x: f32, y: f32, z: f32) {
        self.own(g, s, x, y, z, 0.0, 1.0); let m = &mut self.f.goods.last_mut().unwrap().1; // (half a turn about its own way forward: across and up both change sign, so nothing is mirrored)
        for i in [0, 1, 2, 4, 5, 6] { m[i] = -m[i]; }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_bureau_is_served_over_a_counter_and_its_staff_are_out_of_reach() {
        let mut m = crate::Mall::new(vec![], vec![], vec![], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]); let r = [15.21f32, -28.17, 20.18, -22.85, 17.8, -20.62, 12.47, -25.7];
        m.unit(&r, vec![0, 0, 2, 3], 2, vec![r[0], r[1], r[2], r[3], r[4], r[5], r[0], r[1], r[4], r[5], r[6], r[7]], 0, 0, 1, 0, 0, 0, &[1, 0, 0, 0, 0, 1]); m.build();
        let u = &m.units[0]; let f = forex(u, &stock::tests::few(), 3); assert_eq!(f.pays.len(), 2); assert!(f.goods.iter().any(|g| g.0 == stock::FIRST_MESH + home::ATM));
        eprintln!("bureau: {} triangles in its room, {} pieces", f.room.idx.len() / 3, f.goods.len());
        for p in f.room.pos.chunks_exact(3) { assert!(inside(&u.ring, p[0], -p[2]) > -0.01 && p[1] - u.z > -0.001 && p[1] - u.z <= ROOM + 0.001, "{p:?} {}", inside(&u.ring, p[0], -p[2])); }
        let d = m.door_of(0); let (x0, y0) = (12.0f32, -28.5f32); let (w, h) = (90usize, 90usize); let u = &m.units[0];
        let hit = |x: f32, y: f32| inside(&u.ring, x, y) < 0.25 || f.solids.iter().any(|s| { let (dx, dy) = (s[2] - s[0], s[3] - s[1]); let t = (((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy).max(1e-9)).clamp(0.0, 1.0); (x - s[0] - dx * t).hypot(y - s[1] - dy * t) < 0.25 });
        let at = |x: f32, y: f32| ((x - x0) * 10.0) as usize + ((y - y0) * 10.0) as usize * w; let mut seen = vec![false; w * h]; let mut todo = vec![at(d[0] - d[2] * 0.5, d[1] - d[3] * 0.5)]; seen[todo[0]] = true;
        while let Some(i) = todo.pop() { for (a, b) in [(1i32, 0i32), (-1, 0), (0, 1), (0, -1)] { let (nx, ny) = ((i % w) as i32 + a, (i / w) as i32 + b); if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 { continue; } let j = nx as usize + ny as usize * w; if !seen[j] && !hit(x0 + (nx as f32 + 0.5) * 0.1, y0 + (ny as f32 + 0.5) * 0.1) { seen[j] = true; todo.push(j); } } }
        for p in &f.pays { assert!(seen[at(p[0], p[1])], "no way to {p:?}"); } let b = [(r[0] + r[2]) * 0.5 - 0.7308 * 0.6, (r[1] + r[3]) * 0.5 + 0.6827 * 0.6]; assert!(!seen[at(b[0], b[1])], "one walks in behind the counter");
        let g = f.goods.iter().find(|g| g.0 == stock::FIRST_MESH + home::ATM).unwrap(); assert!(seen[at(g.1[12] - g.1[8] * 0.75, -(g.1[14] - g.1[10] * 0.75))], "no way to the machine");
    }
    #[test]
    fn a_hall_holds_its_things_and_can_be_walked_to_the_counter() {
        let mut m = crate::Mall::new(vec![], vec![], vec![], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        // (as the mall's: 11.4 wide, 17.9 deep, the door in the middle of a short side)
        m.unit(&[0., -17.9, 11.4, -17.9, 11.4, 0., 0., 0.], vec![0, 0, 2, 0], 2, vec![0., -17.9, 11.4, -17.9, 11.4, 0., 0., -17.9, 11.4, 0., 0., 0.], 0, 0, 1, 0, 0, 0, &[1, 0, 0, 0, 0, 1]);
        m.build();
        let u = &m.units[0]; assert!(is_hall(u, 26) && !is_hall(u, 25));
        let f = fit(u, &stock::tests::few(), 3); assert!(f.goods.len() > 20 && f.room.pos.iter().all(|v| v.is_finite()));
        eprintln!("bank: {} triangles in its room, {} pieces, {} signs", f.room.idx.len() / 3, f.goods.len(), f.boards.len());
        for g in &f.goods { let (x, y) = (g.1[12], -g.1[14]); assert!(x > 0.1 && x < 11.3 && y > -17.8 && y < -0.1, "{} at {x} {y}", g.0); }
        for p in f.room.pos.chunks_exact(3) { assert!(p[0] > 0.0 && p[0] < 11.4 && p[2] > 0.0 && p[2] < 17.9 && p[1] - u.z > -0.001 && p[1] - u.z <= ROOM + 0.001, "{p:?}"); }
        for l in lamps(u).chunks_exact(4) { assert!(l[0] > 0.1 && l[0] < 11.3 && l[1] > -17.8 && l[1] < -0.1 && l[2] - u.z < ROOM); }
        // walked over a grid of 0.1 m by somebody 0.5 wide
        let (w, h) = (114usize, 179usize); let hit = |x: f32, y: f32| x < 0.3 || x > 11.1 || y < -17.6 || f.solids.iter().any(|s| { let (dx, dy) = (s[2] - s[0], s[3] - s[1]); let t = (((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy).max(1e-9)).clamp(0.0, 1.0); (x - s[0] - dx * t).hypot(y - s[1] - dy * t) < 0.25 });
        let at = |x: f32, y: f32| ((x * 10.0) as usize).min(w - 1) + ((-y * 10.0) as usize).min(h - 1) * w; let mut seen = vec![false; w * h]; let mut todo = vec![at(5.7, -0.4)]; seen[todo[0]] = true;
        while let Some(i) = todo.pop() { let (x, y) = (i % w, i / w); for (a, b) in [(1i32, 0i32), (-1, 0), (0, 1), (0, -1)] { let (nx, ny) = (x as i32 + a, y as i32 + b); if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 { continue; } let j = nx as usize + ny as usize * w; if !seen[j] && !hit((nx as f32 + 0.5) * 0.1, -(ny as f32 + 0.5) * 0.1) { seen[j] = true; todo.push(j); } } }
        assert_eq!(f.pays.len(), 4); for p in &f.pays { assert!(seen[at(p[0], p[1])], "no way to {p:?}"); }
        for g in f.goods.iter().filter(|g| g.0 == stock::FIRST_MESH + home::ATM) { let q = [g.1[12] - g.1[8] * 0.75, -(g.1[14] - g.1[10] * 0.75)]; assert!(seen[at(q[0], q[1])], "no way to the machine at {q:?}"); }
        assert!(!seen[at(5.7, -17.0)], "the tellers' side is open");
    }
}
