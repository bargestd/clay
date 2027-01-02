//! What stands in the hero's house. Most of it is the mall's (src/mall/home.json, goods.json) and the station's (its fittings), placed again; made here is only what neither has: cupboards and worktops
//! to the rooms' own lengths, tables, the television, wardrobes, showers, a bath, rugs, loungers. Turned in degrees: 0 looks to +y (from the sea), 90 to -x, 180 to -y (to the sea), 270 to +x (to the road).
use crate::house::*;
use accra_train::station::{f::*, C};

const GREY: C = [92, 96, 100]; const LINEN: C = [206, 198, 182]; const INDIGO: C = [44, 62, 96]; const OCHRE: C = [196, 140, 62]; const TERRA: C = [170, 92, 62]; const WORK: C = [66, 66, 68];

impl House {
    fn bx(&mut self, lo: [f32; 3], hi: [f32; 3], c: C, f: u8) { self.st.rooms.boxed(lo, hi, 0.004, c, f); }
    fn ox(&mut self, lo: [f32; 3], hi: [f32; 3], c: C, f: u8) { self.st.out.boxed(lo, hi, 0.004, c, f); }
    /// a table: its top, four legs; `solid`
    fn table(&mut self, out: bool, x: f32, y: f32, z: f32, w: f32, d: f32, h: f32, c: C, f: u8) { let (x0, y0, x1, y1) = (x - w * 0.5, y - d * 0.5, x + w * 0.5, y + d * 0.5); let m = if out { &mut self.st.out } else { &mut self.st.rooms }; m.boxed([x0, y0, z + h - 0.04], [x1, y1, z + h], 0.006, c, f); for (u, v) in [(x0 + 0.05, y0 + 0.05), (x1 - 0.1, y0 + 0.05), (x0 + 0.05, y1 - 0.1), (x1 - 0.1, y1 - 0.1)] { m.boxed([u, v, z], [u + 0.05, v + 0.05, z + h - 0.04], 0.0, DARK, SATIN); } self.block([x0, y0, z], [x1, y1, z + h]); }
    /// a rug: two bands of colour
    fn rug(&mut self, x: f32, y: f32, z: f32, w: f32, d: f32, a: C, b: C) { let (hw, hd) = (w * 0.5, d * 0.5); self.bx([x - hw, y - hd, z], [x + hw, y + hd, z + 0.012], a, PILE); self.st.rooms.pane([[x - hw + 0.14, y - hd + 0.14, z + 0.0135], [x + hw - 0.14, y - hd + 0.14, z + 0.0135], [x + hw - 0.14, y + hd - 0.14, z + 0.0135], [x - hw + 0.14, y + hd - 0.14, z + 0.0135]], b, PILE); }
    /// a flat thing on a wall: a television (`f` SCREEN), a mirror, a picture; the wall along x or y, `s` the way it looks; `c` its middle
    #[allow(clippy::too_many_arguments)]
    fn hang(&mut self, along: u8, at: f32, s: f32, c: f32, z: f32, w: f32, h: f32, edge: f32, rim: C, ink: C, f: u8) {
        let ink = if f == MIRROR { let q = if along == 0 { [c, at + s * 0.5, z] } else { [at + s * 0.5, c, z] }; let r = *self.rooms.iter().find(|(_, r, f)| q[0] > r[0] && q[0] < r[2] && q[1] > r[1] && q[1] < r[3] && z > *f && z < *f + ROOM).expect("a mirror in no room"); self.mirrors.push([r.1[0], r.1[1], r.2, r.1[2], r.1[3], r.2 + ROOM, if along == 0 { c } else { at + s * 0.0355 }, if along == 0 { at + s * 0.0355 } else { c }, z, w * 0.5 - edge, h * 0.5 - edge, (if along == 0 { 2 } else { 0 } + if s > 0.0 { 0 } else { 1 }) as f32]); [0, 0, self.mirrors.len() as u8 - 1] } else { ink };
        let (n, t) = (at + s * 0.004, at + s * 0.034); let (lo, hi) = (n.min(t), n.max(t)); let (a, b) = (c - w * 0.5, c + w * 0.5); let p = |u: f32, o: f32, z: f32| if along == 0 { [u, o, z] } else { [o, u, z] };
        self.bx(p(a, lo, z - h * 0.5), p(b, hi, z + h * 0.5), rim, SATIN); let o = t + s * 0.0015; let (u, v, z0, z1) = (a + edge, b - edge, z - h * 0.5 + edge, z + h * 0.5 - edge); let mut q = [p(u, o, z0), p(v, o, z0), p(v, o, z1), p(u, o, z1)]; if (along == 0) == (s > 0.0) { q.swap(0, 1); q.swap(2, 3); } self.st.rooms.pane(q, ink, f); }
    /// cupboards with a worktop, along x (0) or y (1), their backs at `at`, `s` the way they look
    #[allow(clippy::too_many_arguments)]
    fn units(&mut self, along: u8, at: f32, s: f32, a: f32, b: f32, z: f32, deep: f32, high: f32, c: C, top: C) {
        let p = |u: f32, o: f32, z: f32| if along == 0 { [u, o, z] } else { [o, u, z] }; let o = |d: f32| at + s * d; let put = |h: &mut House, u0: f32, u1: f32, d0: f32, d1: f32, z0: f32, z1: f32, c: C, f: u8| { let (l, r) = (o(d0).min(o(d1)), o(d0).max(o(d1))); h.bx(p(u0, l, z0), p(u1, r, z1), c, f); };
        put(self, a, b, 0.01, deep - 0.06, z, z + 0.1, BLACK, SATIN); put(self, a, b, 0.01, deep - 0.02, z + 0.1, z + high - 0.03, c, SATIN); let n = ((b - a) / 0.62).round().max(1.0); let w = (b - a) / n; for k in 0..n as usize { let u = a + w * k as f32; put(self, u + 0.004, u + w - 0.004, deep - 0.02, deep, z + 0.105, z + high - 0.06, c, SATIN); }
        put(self, a - 0.005, b + 0.005, 0.01, deep + 0.02, z + high - 0.03, z + high, top, MARBLE); let (l, r) = (o(0.0).min(o(deep)), o(0.0).max(o(deep))); let (lo, hi) = (p(a, l, z), p(b, r, z + high)); self.block(lo, hi); }
    /// a wardrobe: shut, its doors teak or painted, or open with what he wears on its rail
    #[allow(clippy::too_many_arguments)]
    fn robe(&mut self, along: u8, at: f32, s: f32, a: f32, b: f32, z: f32, c: C, open: bool) {
        /* (open, as deep as the widest shirt hangs, and a hand over: they had come through its back) */ let (deep, high) = (if open { 0.68f32 } else { 0.58 }, 2.35f32); let p = |u: f32, o: f32, z: f32| if along == 0 { [u, o, z] } else { [o, u, z] }; let o = |d: f32| at + s * d; let f = if c == WHITE { SATIN } else { WOOD }; let put = |h: &mut House, u0: f32, u1: f32, d0: f32, d1: f32, z0: f32, z1: f32, c: C, f: u8| { let (l, r) = (o(d0).min(o(d1)), o(d0).max(o(d1))); h.bx(p(u0, l, z0), p(u1, r, z1), c, f); };
        let n = ((b - a) / if open { 0.9 } else { 0.55 }).round().max(1.0); let w = (b - a) / n;
        if !open { put(self, a, b, 0.01, deep - 0.02, z, z + high, c, f); for k in 0..n as usize { let u = a + w * k as f32; put(self, u + 0.004, u + w - 0.004, deep - 0.02, deep, z + 0.06, z + high - 0.02, c, f); let h = if k % 2 == 0 { u + w - 0.05 } else { u + 0.035 }; put(self, h, h + 0.015, deep, deep + 0.025, z + 0.95, z + 1.25, DARK, SATIN); } }
        else { put(self, a, b, 0.005, 0.02, z, z + high, c, f); for k in 0..=n as usize { let u = a + w * k as f32; put(self, u - 0.01, u + 0.01, 0.01, deep, z, z + high, c, f); } for (z0, t) in [(0.02f32, 0.1f32), (2.0, 0.02), (2.33, 0.02)] { put(self, a, b, 0.02, deep, z + z0, z + z0 + t, c, f); }
            let wear = ["wear-shirt-white", "wear-khaki", "wear-smock", "wear-polo-stripe", "wear-jeans", "wear-shirt-check", "wear-tee-black", "wear-shirt-wax2", "wear-jeans-dark", "wear-tee-red", "wear-jersey"]; let turn = if along == 0 { 90.0 } else { 0.0 }; let mut j = if s > 0.0 { 0 } else { 5 };
            for k in 0..n as usize { let u = a + w * k as f32; let (q, e) = (p(u, o(0.35), z + 1.86), p(u + w, o(0.35), z + 1.86)); self.st.rooms.rod(q, e, 0.012, STEELY, CHROME); let many = ((w - 0.3) / 0.1) as usize; for i in 0..many { let id = wear[(j * 7 + i / 2) % wear.len()]; j += 1; let u = u + 0.17 + (w - 0.34) / (many - 1).max(1) as f32 * i as f32; let q = p(u, o(0.35), z + 1.84); self.st.dyed(id, q[0], q[1], q[2], f32::to_radians(turn), [0, 0, 0]); }
                for (i, id) in ["shoe-sneakers", "shoe-derby", "shoe-slides", "shoe-boots", "shoe-suede"].iter().enumerate() { if i as f32 * 0.24 + 0.3 < w && (i + k) % 5 != 2 { let q = p(u + 0.18 + 0.24 * i as f32, o(0.4), z + 0.12); self.st.dyed(["shoe-sneakers", "shoe-derby", "shoe-slides", "shoe-boots", "shoe-suede"][(i + k * 2) % 5], q[0], q[1], q[2], f32::to_radians(if along == 0 { if s > 0.0 { 0.0 } else { 180.0 } } else if s > 0.0 { 270.0 } else { 90.0 }), [0, 0, 0]); let _ = id; } } } }
        let (l, r) = (o(0.0).min(o(deep)), o(0.0).max(o(deep))); let (lo, hi) = (p(a, l, z), p(b, r, z + high)); self.block(lo, hi); }
    /// open shelves of books and things against a wall
    fn shelf(&mut self, along: u8, at: f32, s: f32, a: f32, b: f32, z: f32, high: f32) { let p = |u: f32, o: f32, z: f32| if along == 0 { [u, o, z] } else { [o, u, z] }; let o = |d: f32| at + s * d; let put = |h: &mut House, u0: f32, u1: f32, d0: f32, d1: f32, z0: f32, z1: f32, c: C, f: u8| { let (l, r) = (o(d0).min(o(d1)), o(d0).max(o(d1))); h.bx(p(u0, l, z0), p(u1, r, z1), c, f); };
        put(self, a, a + 0.025, 0.01, 0.3, z, z + high, TEAK, WOOD); put(self, b - 0.025, b, 0.01, 0.3, z, z + high, TEAK, WOOD); let n = (high / 0.36) as usize; for k in 0..=n { let q = z + (high - 0.025) / n as f32 * k as f32; put(self, a + 0.025, b - 0.025, 0.01, 0.3, q, q + 0.025, TEAK, WOOD); if k == n { break; }
            let inks: [C; 7] = [[150, 52, 44], [38, 62, 88], [206, 184, 140], [52, 84, 62], [222, 216, 204], [176, 122, 48], [64, 58, 62]]; let mut u = a + 0.04 + 0.3 * ((k * 5 % 3) as f32); let end = if k % 2 == 0 { b - 0.35 } else { b - 0.05 }; let mut i = k * 3; while u < end - 0.05 { let w = 0.022 + 0.006 * (i * 7 % 4) as f32; let t = 0.2 + 0.018 * (i * 5 % 5) as f32; put(self, u, u + w, 0.06, 0.2 + 0.01 * (i * 3 % 4) as f32, q + 0.025, q + 0.025 + t, inks[i * 11 % 7], CLOTH); u += w + 0.0015; i += 1; } }
        let (l, r) = (o(0.0).min(o(0.3)), o(0.0).max(o(0.3))); let (lo, hi) = (p(a, l, z), p(b, r, z + high)); self.block(lo, hi); }
    /// a shower: a tray, a rose on its bar, a screen of glass along x at `y`, from `a` to `b`, open from `b` to the wall
    fn shower(&mut self, x0: f32, x1: f32, y: f32, y1: f32, z: f32, a: f32, b: f32) { self.bx([x0, y, z], [x1, y1, z + 0.03], PALE, SATIN); let k = self.st.glass.ink([255; 3], GLASS); self.st.glass.s.face(&[[a, y + 0.03, z + 0.03], [b, y + 0.03, z + 0.03], [b, y + 0.03, z + 2.05], [a, y + 0.03, z + 2.05]], k); self.bx([a, y + 0.018, z + 2.05], [b, y + 0.042, z + 2.075], DARK, ANODISED); self.bx([a, y + 0.018, z + 0.03], [b, y + 0.042, z + 0.045], DARK, ANODISED); self.bx([b - 0.012, y + 0.018, z + 0.045], [b + 0.008, y + 0.042, z + 2.05], DARK, ANODISED); self.block([a, y, z], [b, y + 0.06, z + 2.0]);
        let x = x0 + 0.03; let c = (y + y1) * 0.5 + 0.1; let m = &mut self.st.rooms; m.tube(&[[x, c, z + 1.0], [x, c, z + 2.1], [x + 0.03, c, z + 2.16], [x + 0.32, c, z + 2.16]], 0.011, STEELY, CHROME); m.lathe([x + 0.32, c, z + 2.17], [0.0, 0.0, -1.0], &[[0.0, 0.02], [0.02, 0.03], [0.03, 0.11], [0.04, 0.11], [0.04, 0.0]], STEELY, CHROME); m.boxed([x - 0.025, c - 0.14, z + 1.0], [x + 0.03, c + 0.14, z + 1.05], 0.008, STEELY, CHROME); }
    /// a basin set on a cupboard against a wall, its mirror over it
    fn vanity(&mut self, along: u8, at: f32, s: f32, a: f32, b: f32, z: f32) { self.units(along, at, s, a, b, z, 0.5, 0.8, TEAK, PALE); let c = (a + b) * 0.5; let n = if b - a > 1.5 { 2 } else { 1 }; for k in 0..n { let c = if n == 1 { c } else { a + (b - a) * (0.25 + 0.5 * k as f32) }; let o = if along == 0 { [c, at + s * 0.27, z + 0.8] } else { [at + s * 0.27, c, z + 0.8] }; let t = if along == 0 { [0.0, s] } else { [s, 0.0] }; let m = &mut self.st.rooms; m.lathe(o, [0.0, 0.0, 1.0], &[[0.0, 0.11], [0.03, 0.15], [0.11, 0.2], [0.125, 0.2], [0.125, 0.19], [0.04, 0.13], [0.02, 0.0]], WHITE, GLOSS); let q = [o[0] - t[0] * 0.235, o[1] - t[1] * 0.235]; m.tube(&[[q[0], q[1], o[2]], [q[0], q[1], o[2] + 0.26], [q[0] + t[0] * 0.03, q[1] + t[1] * 0.03, o[2] + 0.285], [q[0] + t[0] * 0.15, q[1] + t[1] * 0.15, o[2] + 0.285], [q[0] + t[0] * 0.16, q[1] + t[1] * 0.16, o[2] + 0.25]], 0.011, STEELY, CHROME); }
        self.hang(along, at, s, c, z + 1.55, b - a, 0.9, 0.012, DARK, [235, 238, 238], MIRROR); }
    fn fan(&mut self, x: f32, y: f32, z: f32) { self.door(leaf::FAN, [x, y], [1.0, 0.0], 1.0, z + ROOM); }
    /// a ceramic pot with a plant in it: what grows is the game's own (`Planting`)
    fn pot(&mut self, out: bool, x: f32, y: f32, z: f32, r: f32, h: f32, tall: f32, c: C) { let m = if out { &mut self.st.out } else { &mut self.st.rooms }; m.lathe([x, y, z], [0.0, 0.0, 1.0], &[[0.0, 0.0], [0.0, r * 0.72], [h, r], [h, r * 0.88], [h - 0.05, r * 0.86]], c, SATIN); m.lathe([x, y, z + h - 0.05], [0.0, 0.0, 1.0], &[[0.0, r * 0.87], [0.001, 0.0]], [74, 54, 40], SOIL); self.pots.push([x, y, z + h - 0.05, tall]); self.block([x - r * 0.8, y - r * 0.8, z], [x + r * 0.8, y + r * 0.8, z + h + tall * 0.5]); }
    /// a lounger of teak with its pad, its head to +y turned `t`
    fn lounger(&mut self, x: f32, y: f32, z: f32, c: C) { for s in [-0.3f32, 0.26] { self.ox([x + s, y - 0.95, z + 0.24], [x + s + 0.05, y + 0.95, z + 0.3], TEAK, WOOD); for v in [-0.85f32, 0.8] { self.ox([x + s, y + v, z], [x + s + 0.05, y + v + 0.05, z + 0.24], TEAK, WOOD); } } self.ox([x - 0.3, y - 0.93, z + 0.3], [x + 0.31, y + 0.32, z + 0.38], c, CLOTH); let k = self.st.out.ink(c, CLOTH); self.st.out.s.cuboid_at([1.0, 0.0, 0.0], [0.0, 0.82, 0.572], [0.0, -0.572, 0.82], [x, y + 0.3, z + 0.3], [-0.3, 0.0, 0.0], [0.31, 0.75, 0.08], 0.01, k); self.block([x - 0.3, y - 0.95, z], [x + 0.31, y + 0.95, z + 0.5]); }
    /// curtains drawn back to either side of a wide opening, in folds, a dark rail over them
    fn drapes(&mut self, y: f32, a: f32, b: f32, z: f32, c: C) { self.bx([a - 0.45, y + 0.05, z + 2.7], [b + 0.45, y + 0.08, z + 2.73], DARK, SATIN); for (u, v) in [(a - 0.4, a - 0.02), (b + 0.02, b + 0.4)] { let n = 6; let w = (v - u) / n as f32; for k in 0..n { let o = if k % 2 == 0 { 0.045 } else { 0.075 }; self.bx([u + w * k as f32, y + o, z + 0.02], [u + w * (k + 1) as f32, y + o + 0.03, z + 2.69], c, CLOTH); } } }
}

pub fn furnish(h: &mut House) { living(h); kitchen(h); wet(h); guest(h); hall(h); upstairs(h); outdoors(h); }

fn living(h: &mut House) {
    // round the television: two sofas, a low table, a rug
    h.rug(5.5, -2.5, 0.0, 3.2, 2.4, LINEN, INDIGO); h.put("pack-sofa", 5.2, -3.95, 0.0, 0.0); h.put("pack-sofa", 7.3, -2.75, 0.0, 90.0); h.put("pack-lounge", 5.3, -2.5, 0.012, 0.0); h.put("pot-green", 5.15, -2.4, 0.49, 20.0); h.put("phone-flat", 5.5, -2.65, 0.49, 30.0);
    h.units(0, -0.47, -1.0, 4.5, 7.1, 0.0, 0.42, 0.46, TEAK, WORK); h.hang(0, -0.47, -1.0, 5.8, 1.35, 1.68, 0.96, 0.012, BLACK, [12, 14, 18], GLOSS); h.put("speaker", 4.72, -0.68, 0.46, 180.0); h.put("speaker", 6.86, -0.68, 0.46, 180.0); h.put("lamp-table", 7.45, -4.55, 0.0, 0.0);
    h.pot(false, 7.45, -4.95, 0.0, 0.2, 0.4, 1.1, PALE); h.pot(false, 1.0, -0.8, 0.0, 0.2, 0.42, 1.2, TERRA);
    // the table to eat at, by the kitchen
    h.table(false, -0.9, -2.9, 0.0, 1.0, 2.2, 0.76, TEAK, WOOD); for y in [-3.6f32, -2.9, -2.2] { h.put("pack-diner", -1.72, y, 0.0, 270.0); h.put("pack-diner", -0.08, y, 0.0, 90.0); for x in [-1.2f32, -0.6] { h.place(x, y, 0.76); } } h.put("pack-bowl", -0.9, -2.55, 0.76, 0.0); h.put("pot-green", -0.9, -3.2, 0.76, 0.0);
    h.shelf(0, -0.47, -1.0, -2.9, -1.0, 0.0, 2.1); h.hang(0, -0.47, -1.0, 0.2, 1.6, 0.9, 1.2, 0.05, OAK, [188, 98, 128], KENTE);
    h.drapes(-5.375, 0.4, 6.4, 0.0, LINEN); h.fan(5.4, -2.6, 0.0); h.fan(-0.9, -2.9, 0.0);
}
impl House {
    /// a place laid at a table: a plate on a mat, a glass
    fn place(&mut self, x: f32, y: f32, z: f32) { let m = &mut self.st.rooms; m.lathe([x, y, z], [0.0, 0.0, 1.0], &[[0.004, 0.19], [0.004, 0.0]], LINEN, PILE); m.lathe([x, y, z + 0.004], [0.0, 0.0, 1.0], &[[0.0, 0.07], [0.018, 0.13], [0.021, 0.128], [0.009, 0.085], [0.007, 0.0]], WHITE, GLOSS); let s = if x < -0.9 { 1.0 } else { -1.0 }; m.lathe([x + 0.02 * s, y + 0.2 * s, z], [0.0, 0.0, 1.0], &[[0.0, 0.028], [0.12, 0.036], [0.12, 0.033], [0.01, 0.026], [0.01, 0.0]], [196, 214, 216], GLOSS); }
}
fn kitchen(h: &mut House) {
    // along the house's west end: worktop, sink under the window, the range; along the inner wall the tall things
    h.units(1, -9.875, 1.0, -5.3, -1.1, 0.0, 0.62, 0.92, WHITE, WORK); let m = &mut h.st.rooms; m.boxed([-9.72, -2.85, 0.921], [-9.34, -1.95, 0.925], 0.0, STEELY, BRUSH); m.boxed([-9.68, -2.8, 0.9255], [-9.38, -2.42, 0.927], 0.0, [70, 72, 74], BRUSH); m.boxed([-9.68, -2.38, 0.9255], [-9.38, -2.0, 0.927], 0.0, [70, 72, 74], BRUSH); m.tube(&[[-9.76, -2.4, 0.92], [-9.76, -2.4, 1.16], [-9.73, -2.4, 1.2], [-9.56, -2.4, 1.2], [-9.54, -2.4, 1.15]], 0.011, STEELY, CHROME);
    h.put("kitchen", -8.0, -0.74, 0.0, 180.0); h.put("fridge", -6.15, -0.8, 0.0, 180.0); h.units(0, -0.47, -1.0, -5.78, -4.95, 0.0, 0.6, 2.13, WHITE, WHITE); h.put("pack-plates", -8.9, -0.72, 0.94, 0.0);
    h.put("microwave", -9.58, -1.35, 0.92, 270.0); h.put("pack-coffee", -9.5, -4.9, 0.92, 270.0); h.put("pot-jug", -9.6, -4.1, 0.92, 0.0); h.put("plantain-ripe", -9.5, -3.45, 0.92, 90.0);
    // the island, and its stools
    { let (x0, x1, y0, y1) = (-7.9f32, -5.5f32, -3.5f32, -2.55f32); h.bx([x0 + 0.05, y0 + 0.3, 0.0], [x1 - 0.05, y1 - 0.05, 0.1], BLACK, SATIN); h.bx([x0 + 0.02, y0 + 0.28, 0.1], [x1 - 0.02, y1 - 0.02, 0.9], TEAK, WOOD); h.bx([x0, y0, 0.9], [x1, y1, 0.94], PALE, MARBLE); h.block([x0, y0 + 0.28, 0.0], [x1, y1, 0.94]); for x in [-7.4f32, -6.7, -6.0] { h.put("stool", x, -3.65, 0.0, 0.0); } h.put("mangoes", -7.3, -2.95, 0.94, 0.0); h.put("pack-bowl", -6.2, -2.9, 0.94, 0.0); }
    for x in [-7.3f32, -6.7, -6.1] { let m = &mut h.st.rooms; m.rod([x, -3.0, 2.05], [x, -3.0, 3.0], 0.004, BLACK, SATIN); m.lathe([x, -3.0, 2.06], [0.0, 0.0, -1.0], &[[0.0, 0.02], [0.03, 0.05], [0.2, 0.12], [0.2, 0.11], [0.15, 0.07]], DARK, SATIN); m.lathe([x, -3.0, 1.9], [0.0, 0.0, -1.0], &[[0.0, 0.0], [0.0, 0.06], [0.03, 0.055], [0.05, 0.0]], [255, 236, 206], LAMP); }
    h.drapes(-5.375, -8.9, -4.1, 0.0, LINEN);
}
/// the bathrooms and the laundry, on both floors
fn wet(h: &mut House) {
    let wc = |h: &mut House, x: f32, y: f32, z: f32, t: f32| { h.put("fix-wc", x, y, z, t); let (s, c) = t.to_radians().sin_cos(); let v = [x + 0.48 * c, y + 0.48 * s]; h.put("fix-roll", v[0], v[1], z + 0.7, t); };
    // the guests'
    h.vanity(1, -3.47, -1.0, 1.35, 2.35, 0.0); wc(h, -3.47, 3.1, 0.0, 90.0); h.shower(-5.33, -3.47, 4.25, 5.375, 0.0, -5.33, -4.3);
    // the cloakroom
    h.vanity(1, 7.875, -1.0, 3.3, 4.3, 0.0); wc(h, 5.6, 5.375, 0.0, 180.0);
    // the laundry
    h.put("washer", -2.9, 5.03, 0.0, 180.0); h.units(1, -1.67, -1.0, 2.2, 5.3, 0.0, 0.55, 0.92, WHITE, PALE); h.put("basket", -1.95, 2.8, 0.92, 90.0); h.put("folded", -1.95, 3.6, 0.92, 90.0); h.put("folded", -1.95, 3.6, 0.97, 92.0); h.put("folded", -1.95, 4.1, 0.92, 90.0);
    // the family's: a bath under the window
    let z = UP; h.vanity(1, -2.67, -1.0, 1.9, 3.2, z); wc(h, -5.33, 2.2, z, 270.0); { let (x0, x1, y0, y1) = (-5.33f32, -3.5f32, 4.55f32, 5.375f32); h.bx([x0, y0, z], [x1, y0 + 0.04, z + 0.56], PALE, PORCELAIN); h.bx([x1 - 0.04, y0, z], [x1, y1, z + 0.56], PALE, PORCELAIN); for (a, b) in [([x0, y0 - 0.01], [x1 + 0.01, y0 + 0.08]), ([x0, y1 - 0.08], [x1 + 0.01, y1]), ([x0, y0 + 0.08], [x0 + 0.1, y1 - 0.08]), ([x1 - 0.1, y0 + 0.08], [x1 + 0.01, y1 - 0.08])] { h.bx([a[0], a[1], z + 0.56], [b[0], b[1], z + 0.59], WHITE, GLOSS); }
        // (its inside: four sides leaning in to its floor)
        let (t, b) = ([x0 + 0.1, y0 + 0.08, x1 - 0.1, y1 - 0.08], [x0 + 0.24, y0 + 0.16, x1 - 0.3, y1 - 0.16]); let (u, l) = (z + 0.575, z + 0.16); let m = &mut h.st.rooms; let k = m.ink(WHITE, GLOSS); m.s.face(&[[b[0], b[1], l], [b[2], b[1], l], [b[2], b[3], l], [b[0], b[3], l]], k); m.s.face(&[[t[0], t[1], u], [b[0], b[1], l], [b[0], b[3], l], [t[0], t[3], u]].map(|q| q).iter().rev().copied().collect::<Vec<_>>(), k); m.s.face(&[[t[2], t[1], u], [b[2], b[1], l], [b[2], b[3], l], [t[2], t[3], u]], k); m.s.face(&[[t[0], t[1], u], [t[2], t[1], u], [b[2], b[1], l], [b[0], b[1], l]].iter().rev().copied().collect::<Vec<_>>(), k); m.s.face(&[[t[0], t[3], u], [t[2], t[3], u], [b[2], b[3], l], [b[0], b[3], l]], k); m.tube(&[[x1 - 0.06, 4.96, z + 0.59], [x1 - 0.06, 4.96, z + 0.74], [x1 - 0.1, 4.96, z + 0.77], [x1 - 0.24, 4.96, z + 0.77], [x1 - 0.25, 4.96, z + 0.73]], 0.014, STEELY, CHROME); h.block([x0, y0, z], [x1, y1, z + 0.6]); }
    h.put("fix-towel", -2.67, 3.9, z + 1.2, 90.0);
    // his
    h.vanity(1, 5.47, 1.0, 2.75, 4.25, z); wc(h, 7.875, 3.35, z, 90.0); h.shower(5.47, 7.875, 4.4, 5.375, z, 5.47, 7.0);
}
fn guest(h: &mut House) { h.rug(-7.9, 1.5, 0.0, 3.0, 2.0, LINEN, TERRA); h.put("bed-grey", -7.9, 0.76, 0.0, 0.0); for x in [-9.1f32, -6.7] { h.put("bedside", x, -0.11, 0.0, 0.0); h.put("lamp-table", x, -0.1, 0.65, 0.0); } h.robe(1, -5.47, -1.0, 3.1, 5.3, 0.0, WHITE, false); h.put("stand-round", -9.5, 4.9, 0.0, 180.0); h.put("pack-lounge", -8.7, 4.7, 0.0, 180.0); h.hang(0, -0.33, 1.0, -7.9, 1.85, 1.3, 0.7, 0.03, OAK, [60, 110, 128], KENTE); h.fan(-7.9, 2.4, 0.0); }
fn hall(h: &mut House) {
    h.units(0, -0.33, 1.0, 4.7, 6.5, 0.0, 0.36, 0.8, TEAK, PALE); h.hang(0, -0.33, 1.0, 5.6, 1.6, 0.9, 1.1, 0.03, TEAK, [235, 238, 238], MIRROR); h.put("pot-violet", 4.95, -0.14, 0.8, 0.0); h.put("lamp-table", 6.2, -0.14, 0.8, 0.0); h.put("phone-flat", 5.5, -0.12, 0.8, 20.0);
    h.bx([6.3, 1.0, 0.0], [7.7, 1.66, 0.012], [86, 74, 60], PILE); for (k, id) in ["shoe-flip-flops", "shoe-sneakers", "shoe-slides"].iter().enumerate() { h.put(id, 6.3 + 0.35 * k as f32, 2.68, 0.0, 180.0); } h.pot(false, 7.45, 2.5, 0.0, 0.2, 0.42, 1.3, PALE); h.pot(false, -1.2, 5.0, 0.0, 0.2, 0.42, 1.4, TERRA); h.hang(1, -1.53, 1.0, 2.2, 1.6, 1.4, 1.0, 0.04, OAK, [188, 98, 128], KENTE);
}
fn upstairs(h: &mut House) { let z = UP;
    // his room: the bed looks along the sea to the morning
    h.rug(3.9, -3.1, z, 2.6, 3.0, LINEN, GREY); h.put("bed-ribbed", 3.17, -3.1, z, 270.0); for y in [-1.72f32, -4.48] { h.put("bedside", 2.29, y, z, 270.0); h.put("lamp-table", 2.3, y, z + 0.65, 0.0); } h.put("dresser", 4.85, -0.74, z, 180.0); h.hang(0, -0.47, -1.0, 4.85, z + 1.55, 1.3, 0.75, 0.012, BLACK, [12, 14, 18], GLOSS); h.put("watch-gold", 4.5, -0.75, z + 0.85, 180.0); h.put("scent-square", 5.3, -0.7, z + 0.85, 180.0); h.put("pack-lounge", 7.0, -2.6, z, 90.0); h.put("pack-sofa", 7.4, -3.9, z, 90.0); h.hang(1, 2.07, 1.0, -3.1, z + 2.0, 1.6, 0.8, 0.03, OAK, [44, 62, 96], KENTE); h.drapes(-5.375, 2.9, 7.1, z, GREY); h.fan(4.9, -3.0, z);
    h.robe(1, 5.47, 1.0, -0.28, 2.28, z, [222, 200, 168], true); h.robe(1, 7.875, -1.0, -0.28, 2.28, z, [222, 200, 168], true);
    // the den: films, games, a desk
    h.put("cinema", 0.1, -3.7, z, 90.0); h.put("cinema", 0.1, -3.05, z, 90.0); h.put("cinema", 0.1, -2.4, z, 90.0); h.units(1, -3.13, 1.0, -4.4, -1.7, z, 0.4, 0.42, BLACK, WORK); h.hang(1, -3.13, 1.0, -3.05, z + 1.4, 2.0, 1.14, 0.012, BLACK, [12, 14, 18], GLOSS); h.put("sub", -2.85, -1.3, z, 270.0); h.put("speaker", -2.92, -4.2, z + 0.42, 270.0); h.put("speaker", -2.92, -1.9, z + 0.42, 270.0); h.rug(-1.3, -3.05, z, 2.0, 2.4, GREY, INDIGO);
    h.table(false, 1.6, -2.6, z, 0.65, 1.5, 0.74, OAK, WOOD); h.put("monitor-24", 1.72, -2.6, z + 0.74, 90.0); h.put("keyboard", 1.42, -2.6, z + 0.74, 90.0); h.put("chair-task", 0.95, -1.5, z, 200.0); h.put("laptop", 1.55, -3.1, z + 0.74, 80.0); h.drapes(-5.375, -2.5, 1.3, z, GREY); h.fan(-1.0, -3.0, z);
    // the other two
    h.rug(-7.9, -2.6, z, 3.0, 2.2, LINEN, OCHRE); h.put("bed-quilt", -7.9, -1.61, z, 0.0); for x in [-9.15f32, -6.65] { h.put("bedside", x, -0.69, z, 180.0); h.put("lamp-table", x, -0.68, z + 0.65, 180.0); } h.table(false, -3.6, -3.9, z, 0.6, 1.3, 0.74, OAK, WOOD); h.put("laptop", -3.6, -3.9, z + 0.74, 90.0); h.put("pack-diner", -4.3, -3.9, z, 270.0); h.robe(1, -3.27, -1.0, -2.6, -0.95, z, WHITE, false); h.fan(-7.0, -3.4, z); h.hang(0, -0.47, -1.0, -7.9, z + 1.85, 1.3, 0.7, 0.03, OAK, [196, 140, 62], KENTE);
    h.rug(-7.9, 1.6, z, 3.0, 2.0, LINEN, SAGE); h.put("bed-stripe", -7.9, 0.7, z, 180.0); for x in [-9.1f32, -6.7] { h.put("bedside", x, -0.11, z, 0.0); h.put("lamp-table", x, -0.1, z + 0.65, 0.0); } h.robe(1, -5.47, -1.0, 2.9, 5.3, z, WHITE, false); h.put("football", -9.4, 4.7, z, 0.0); h.put("dresser-2", -7.8, 5.1, z, 180.0); h.fan(-7.9, 2.4, z);
    // the landing, where one reads
    h.shelf(1, -2.53, 1.0, 1.5, 3.9, z, 2.1); h.put("pack-sofa", 4.85, 2.3, z, 90.0); h.put("pack-lounge", 3.7, 2.3, z, 90.0); h.rug(3.8, 2.3, z, 2.0, 2.6, LINEN, TERRA); h.pot(false, 4.95, 0.9, z, 0.2, 0.42, 1.3, PALE); h.put("laptop", 3.7, 2.3, z + 0.49, 110.0);
}
fn outdoors(h: &mut House) { let t = -0.02;
    // the terrace: a table under a parasol, sofas, loungers to the sea
    h.table(true, -6.5, -7.7, t, 2.0, 1.0, 0.75, TEAK, WOOD); for x in [-7.1f32, -5.9] { h.put("pack-diner", x, -8.55, t, 0.0); h.put("pack-diner", x, -6.85, t, 180.0); } h.put("parasol-stripes", -6.5, -7.7, t, 0.0); h.put("pack-sofa", 3.4, -6.15, t, 180.0); h.put("pack-sofa", 5.6, -7.3, t, 90.0); h.put("pack-lounge", 3.6, -7.5, t, 0.0); h.pot(true, 7.5, -6.1, t, 0.26, 0.55, 1.5, TERRA); h.pot(true, -9.6, -6.1, t, 0.26, 0.55, 1.5, TERRA); h.pot(true, 8.55, 2.9, t, 0.24, 0.55, 1.4, DARK);
    let g = -DOWN + 0.02; for (k, x) in [-10.2f32, -8.4, 5.2, 7.0].iter().enumerate() { h.lounger(*x, -12.6, g, if k < 2 { LINEN } else { INDIGO }); } for (x, n) in [(-9.3f32, "parasol-rings"), (6.1, "parasol-alt")] { h.put(n, x, -11.9, g, 0.0); }
    // the balcony
    let b = UP - 0.02; h.put("pack-lounge", 5.0, -6.7, b, 0.0); for (x, a) in [(4.1f32, 270.0f32), (5.9, 90.0)] { h.put("pack-diner", x, -6.7, b, a); } h.pot(true, -2.7, -6.0, b, 0.22, 0.5, 1.3, TERRA); h.pot(true, 7.5, -7.1, b, 0.22, 0.5, 1.3, TERRA);
    // trees: coconut palms to the sea, royal palms by the drive (x, y, how tall for its kind, 0 a coconut palm and 1 a royal)
    h.trees.extend([[-15.0, -12.5, 1.0, 0.0], [-13.2, -8.0, 0.85, 0.0], [12.5, -12.6, 1.05, 0.0], [17.8, -9.5, 0.9, 0.0], [-15.6, 6.8, 0.95, 0.0], [12.6, -5.6, 0.7, 1.0], [19.4, -2.4, 0.7, 1.0]]);
    // where the car stands, and where he wakes
}
