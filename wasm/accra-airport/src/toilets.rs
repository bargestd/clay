//! The terminal's toilets, as the train station's are (Kobina, 1 Jan 2027: "the toilets have no doors. the toilets equipments have to match the train station one. the toilet cubicle as well, maybe
//! except the color"): his own fittings out of the station's files (wasm/accra-train/src/fix), put together as station.rs `fixes` does, its cubicles to its measures in our colours, its timber door.
use crate::{gallery::*, hall::*};
use accra_rooms::{finish::*, shape::*, Mesh, P};
type C = [u8; 3];
const CHINA: C = [246, 246, 242]; const STEELY: C = [178, 181, 184]; const BLACKISH: C = [38, 39, 42]; const PURE: C = [240, 240, 238];
/// a cubicle as the station's: how deep, where its boards begin and end, its door's width, how thick a board is
const LONG: f32 = 1.55; const FOOT: f32 = 0.15; const HEAD: f32 = 2.03; const LEAF: f32 = 0.66; const BOARD: f32 = 0.0175;

/// one of his models (accra-train tools/train/fixpack.py: corners, indices; then a place and a way out a corner, x y z), `size` times as large, at `o`
fn his(m: &mut Mesh, b: &[u8], o: P, size: f32, c: C, f: u8) {
    let u = |k: usize| u32::from_le_bytes([b[k], b[k + 1], b[k + 2], b[k + 3]]); let (nv, ni) = (u(0) as usize, u(4) as usize); let g = |k: usize| f32::from_bits(u(8 + k * 4)); let first = (m.pos.len() / 3) as u32;
    for k in 0..nv { let k = k * 6; m.vert([o[0] + size * g(k), o[1] + size * g(k + 1), o[2] + size * g(k + 2)], [g(k + 3), g(k + 4), g(k + 5)], c, f); } let at = 8 + nv * 24; m.idx.extend((0..ni).map(|k| first + u16::from_le_bytes([b[at + k * 2], b[at + k * 2 + 1]]) as u32));
}
fn bx(m: &mut Mesh, a: P, b: P, c: C, f: u8) { HERE.boxed(m, (a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0, a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], c, f); }
macro_rules! file { ($far:expr, $n:literal) => { if $far { &include_bytes!(concat!("../../accra-train/src/fix/", $n, "_far.bin"))[..] } else { &include_bytes!(concat!("../../accra-train/src/fix/", $n, ".bin"))[..] } } }
/// the names of what `fittings` makes
pub(crate) const OURS: [&str; 11] = ["fix-wc", "fix-roll", "fix-basin", "fix-soap", "fix-towel", "fix-dryer", "fix-bin", "fix-urinal", "wc way in", "cubicle door m", "cubicle door w"];
/// each at its place on a wall: the wall at y 0, the floor at z 0, its front along +y
pub(crate) fn fittings(far: bool) -> Vec<(&'static str, Mesh)> {
    let n = if far { 6 } else { 12 }; let mut o = vec![]; let mut put = |name: &'static str, f: &dyn Fn(&mut Mesh)| { let mut m = Mesh::default(); f(&mut m); o.push((name, m)); };
    put("fix-wc", &|m| { his(m, file!(far, "pan"), [0.0, 0.002, 0.0], 1.0, CHINA, GLOSS); his(m, file!(far, "seat"), [0.0, 0.002, 0.0], 1.0, PURE, SATIN); his(m, file!(far, "flush"), [0.0, 0.003, 1.06], 1.0, STEELY, CHROME); bx(m, [-0.105, 0.0, 0.99], [0.105, 0.004, 1.13], BLACKISH, SATIN); });
    put("fix-roll", &|m| { his(m, file!(far, "holder"), [0.0; 3], 1.0, STEELY, CHROME); his(m, file!(far, "paper"), [0.0; 3], 1.0, PURE, PAINT); });
    put("fix-basin", &|m| { his(m, file!(far, "basin"), [0.0, 0.0, 0.86], 1.0, CHINA, GLOSS); his(m, file!(far, "tap"), [0.0, 0.07, 0.859], 1.0, STEELY, CHROME); turned(m, [0.0, 0.228, 0.42], &[(0.285, 0.018), (0.12, 0.018), (0.115, 0.034), (0.012, 0.034), (0.0, 0.030), (0.0, 0.0)], n, STEELY, CHROME); rod(m, [0.0, 0.228, 0.515], [0.0, 0.0, 0.515], 0.016, n, STEELY, CHROME); });
    put("fix-soap", &|m| { his(m, file!(far, "soapcase"), [0.0; 3], 1.0, STEELY, BRUSHED); his(m, file!(far, "soapbase"), [0.0; 3], 1.0, BLACKISH, SATIN); });
    put("fix-towel", &|m| { his(m, file!(far, "towelcase"), [0.0; 3], 1.0, STEELY, BRUSHED); his(m, file!(far, "towelbase"), [0.0; 3], 1.0, BLACKISH, SATIN); bx(m, [-0.115, 0.066, -0.052], [0.115, 0.0715, 0.05], PURE, PAINT); });
    put("fix-dryer", &|m| { his(m, file!(far, "towelcase"), [0.0; 3], 1.0, STEELY, BRUSHED); his(m, file!(far, "drylid"), [0.0; 3], 1.0, BLACKISH, SATIN); his(m, file!(far, "drybase"), [0.0; 3], 1.0, BLACKISH, SATIN); bx(m, [-0.088, 0.038, -0.014], [0.088, 0.084, 0.004], STEELY, CHROME); bx(m, [0.030, 0.124, 0.0145], [0.036, 0.1285, 0.0185], [60, 255, 120], GLOWS); });
    put("fix-bin", &|m| { his(m, file!(far, "bincase"), [0.0; 3], 1.0, STEELY, BRUSHED); his(m, file!(far, "binbase"), [0.0; 3], 1.0, BLACKISH, SATIN); });
    put("fix-urinal", &|m| { his(m, file!(far, "urinal"), [0.0, 0.0, 0.50], 1.0, CHINA, GLOSS); rod(m, [0.0, 0.05, 1.05], [0.0, 0.05, 1.25], 0.012, n, STEELY, CHROME); rod(m, [0.0, 0.05, 1.24], [0.0, 0.0, 1.24], 0.012, n, STEELY, CHROME); rod(m, [0.0, 0.05, 1.19], [0.0, 0.084, 1.19], 0.022, n, STEELY, CHROME); rod(m, [0.0, 0.07, 0.40], [0.0, 0.07, 0.52], 0.018, n, STEELY, CHROME); rod(m, [0.0, 0.07, 0.41], [0.0, 0.0, 0.41], 0.016, n, STEELY, CHROME); });
    // the way in: timber with a steel kick and a lever either side, hinged at x 0
    put("wc way in", &|m| { bx(m, [0.0, -0.022, 0.01], [0.88, 0.022, 2.09], [134, 88, 56], WOOD); for y in [-1.0f32, 1.0] { let at = |d: f32| { let (a, b) = (y * d, y * 0.0215); [a.min(b), a.max(b)] }; let k = at(0.0245); bx(m, [0.02, k[0], 0.03], [0.86, k[1], 0.26], STEELY, BRUSHED); let k = at(0.027); bx(m, [0.76, k[0], 0.94], [0.81, k[1], 1.14], STEELY, CHROME); let k = at(0.075); bx(m, [0.777, k[0], 1.032], [0.793, k[1], 1.048], STEELY, CHROME); let k = [y * 0.060, y * 0.076]; bx(m, [0.67, k[0].min(k[1]), 1.032], [0.793, k[0].max(k[1]), 1.048], STEELY, CHROME); } });
    // a cubicle's, men's and women's: the board, his partition's lock with the green that says it is free, its hinges, a hook
    for (k, name) in ["cubicle door m", "cubicle door w"].into_iter().enumerate() { put(name, &|m| { bx(m, [0.0, -BOARD / 2.0, FOOT], [LEAF, BOARD / 2.0, HEAD], BOARDS[k].0, SATIN); let o = [0.6, 0.0, 1.02];
        if far { for y in [-1.0f32, 1.0] { let (a, b) = (y * BOARD / 2.0, y * 0.022); bx(m, [0.575, a.min(b), 0.985], [0.625, a.max(b), 1.055], STEELY, CHROME); } } else { for b in [&include_bytes!("../../accra-train/src/fix/lockout.bin")[..], include_bytes!("../../accra-train/src/fix/lockin.bin"), include_bytes!("../../accra-train/src/fix/slot.bin")] { his(m, b, o, 1.35, STEELY, CHROME); }
            let (y, a) = (0.01447 * 1.35, 0.0145); m.quad([[o[0] + a, y, o[2] + 0.0128], [o[0] - a, y, o[2] + 0.0128], [o[0] - a, y, o[2] + 0.0296], [o[0] + a, y, o[2] + 0.0296]], [40, 190, 90], GLOSS); for z in [0.34f32, 1.82] { bx(m, [-0.010, -0.0125, z], [0.055, 0.0125, z + 0.095], STEELY, CHROME); } bx(m, [0.322, -0.045, 1.672], [0.338, -BOARD / 2.0, 1.688], STEELY, CHROME); } }); }
    o
}
/// the boards' colour and their cut edge, men's then women's
const BOARDS: [(C, C); 2] = [([30, 92, 98], [16, 52, 58]), ([118, 58, 88], [70, 32, 52])];
impl Build {
    /// as `put`, `k` times as large
    fn sized(&mut self, name: &str, s: Spot, x: f32, y: f32, z: f32, k: f32) { self.put(name, s, x, y, z); let i = self.index(name); let at = &mut self.h.parts[i].at; let n = at.len() - 16; for v in &mut at[n..n + 12] { *v *= k; } }
    /// a pair of toilets behind one wall, in the frame of a shop (its front on y 0, its rooms back from it): a door each, a wall that keeps the look out, cubicles, basins under a long mirror
    pub fn toilets(&mut self, s: Spot, w: f32, deep: f32, high: f32) {
        let half = w / 2.0; let tile: C = [226, 228, 222]; let (door, tall) = (0.98f32, 2.14f32); { let (p, q) = (s.at(-half, -deep, 0.0), s.at(half, 0.1, 0.0)); self.stand([p[0].min(q[0]), p[1].min(q[1]), p[0].max(q[0]), p[1].max(q[1])], s.o[2], s.o[2], 0); }
        // (with its door shut one sees nothing of the terminal from in there)
        for (k, x) in [(0, -half), (1, 0.0)] { let (p, q) = (s.at(x, -deep, 0.0), s.at(x + half, -0.17, 0.0)); self.h.shut.push(([p[0].min(q[0]), p[1].min(q[1]), s.o[2] - 0.1, p[0].max(q[0]), p[1].max(q[1]), s.o[2] + high], self.h.moves.doors.len() + k)); }
        { let mut x = -half; for c in [-half / 2.0, half / 2.0, half + 1.0] { let b = (c - door / 2.0).min(half); let m = &mut self.h.solid; let (u, v) = (if x == -half { x - 0.13 } else { x }, if b == half { b + 0.13 } else { b }); wall(m, s, u, v, 0.0, high + 0.02, PALE, PANEL); wall(m, Spot { o: s.at(0.0, 0.012, 0.0), d: s.d }, u, v, 0.0, 0.14, BLACK, SATIN); wall(m, Spot { o: s.at(0.0, -0.16, 0.0), d: [-s.d[0], -s.d[1]] }, -b, -x, 0.0, high, tile, TILED); self.block(s, (x + b) / 2.0, -0.08, b - x, 0.16, high);
            if b < half { wall(&mut self.h.solid, s, b, c + door / 2.0, tall, high, PALE, PANEL); wall(&mut self.h.solid, Spot { o: s.at(0.0, -0.16, 0.0), d: [-s.d[0], -s.d[1]] }, -(c + door / 2.0), -b, tall, high, tile, TILED);
                // (the frame fills what is between the wall and the leaf)
                let m = &mut self.h.solid; for e in [-1.0f32, 1.0] { s.boxed(m, c + e * 0.4845, -0.08, 0.0, 0.075, 0.20, 2.17, STEEL, ANODISED); } s.boxed(m, c, -0.08, 2.098, 0.895, 0.20, 0.072, STEEL, ANODISED); self.hinged(Spot { o: s.at(c, -0.10, 0.0), d: s.d }, "wc way in", 0.88, 1.5); } x = c + door / 2.0; if b >= half { break; } } }
        for (k, e) in [-1.0f32, 1.0].into_iter().enumerate() {
            let (a, b) = if e < 0.0 { (-half, 0.0) } else { (0.0, half) }; let c = (a + b) / 2.0; let wide = b - a; let m = &mut self.h.solid; let q = |x: f32, y: f32, z: f32| s.at(x, y, z); let (board, edge) = BOARDS[k];
            m.quad([q(a, -deep, 0.006), q(b, -deep, 0.006), q(b, 0.0, 0.006), q(a, 0.0, 0.006)], [168, 166, 160], TILE); m.quad([q(a, 0.0, high - 0.1), q(b, 0.0, high - 0.1), q(b, -deep, high - 0.1), q(a, -deep, high - 0.1)], WHITE, CEILING);
            wall(m, Spot { o: q(c, -deep, 0.0), d: s.d }, -wide / 2.0, wide / 2.0, 0.0, high, tile, TILED); let inner = if e < 0.0 { b - 0.06 } else { a + 0.06 };
            // (the wall behind the basins glazed in the city's teal)
            for (x, g) in [(a + 0.06, 1.0f32), (b - 0.06, -1.0)] { wall(m, Spot { o: q(x, -deep / 2.0, 0.0), d: [s.d[1] * g, -s.d[0] * g] }, -deep / 2.0, deep / 2.0, 0.0, high, if x == inner { [34, 104, 104] } else { tile }, TILED); }
            let (x, y, l) = (c, -1.62, (wide - 3.1).clamp(1.5, 2.3)); s.boxed(m, x, y, 0.0, l, 0.12, high - 0.1, tile, TILED); self.block(s, x, y, l, 0.12, high);
            // the cubicles, wall to wall: boards on steel feet, a rail along their heads, in each a pan hung on the wall, its plate, its paper, the women's a bin
            let (x0, x1) = (a + 0.06, b - 0.06); let n = ((x1 - x0) / 0.96) as usize; let cell = (x1 - x0) / n as f32; let side = (cell - LEAF - 0.02) / 2.0; let front = -deep + LONG; let m = &mut self.h.solid;
            for i in 1..n { let x = x0 + i as f32 * cell; s.boxed(m, x, front - LONG / 2.0, FOOT, BOARD, LONG, HEAD - FOOT, board, SATIN); s.boxed(m, x, -deep + 0.12, 0.0, 0.022, 0.022, FOOT, STEELY, CHROME); } s.boxed(m, (x0 + x1) / 2.0, front, HEAD, x1 - x0, 0.044, 0.035, STEELY, ANODISED);
            for i in 0..n { let (l, r) = (x0 + i as f32 * cell, x0 + (i + 1) as f32 * cell); let mid = (l + r) / 2.0; for (x, h) in [(l + side / 2.0, l + side - 0.002), (r - side / 2.0, r - side + 0.002)] { let m = &mut self.h.solid; s.boxed(m, x, front, FOOT, side, BOARD, HEAD - FOOT, board, SATIN); s.boxed(m, h, front, FOOT, 0.005, BOARD + 0.002, HEAD - FOOT - 0.002, edge, SATIN); s.boxed(m, x, front, 0.0, 0.022, 0.022, FOOT, STEELY, CHROME); s.boxed(m, x, front, 0.0, 0.06, 0.06, 0.006, STEELY, CHROME); self.block(s, x, front, side, 0.03, 2.1); }
                if i > 0 { self.block(s, l, front - LONG / 2.0, 0.03, LONG, 2.1); } self.put("fix-wc", s, mid, -deep, 0.0); self.block(s, mid, -deep + 0.27, 0.38, 0.54, 1.0); let right = Spot { o: q(l + if i > 0 { BOARD / 2.0 } else { 0.0 }, -deep + 0.66, 0.0), d: [s.d[1], -s.d[0]] }; self.put("fix-roll", right, 0.0, 0.0, 0.72); if k == 1 { self.put("fix-bin", s, l + 0.16, -deep + 0.02, 0.0); }
                self.hinged(Spot { o: q(mid, front, 0.0), d: s.d }, ["cubicle door m", "cubicle door w"][k], LEAF, 0.8); }
            // basins along the dividing wall, soap by each, one long mirror in a steel frame lit above and below
            let l = (deep - LONG - 2.3).max(1.6); let mid = -(deep - LONG + 1.5) / 2.0 - 0.1; let g = e; let v = Spot { o: q(inner, mid, 0.0), d: [s.d[1] * g, -s.d[0] * g] }; let t = (l / 0.8) as i32; let m = &mut self.h.solid; let wm = t as f32 * 0.8 - 0.04;
            v.boxed(m, 0.0, 0.009, 1.308, wm + 0.024, 0.018, 0.934, STEELY, ANODISED); { let q = [v.at(wm / 2.0, 0.021, 1.32), v.at(-wm / 2.0, 0.021, 1.32), v.at(-wm / 2.0, 0.021, 2.23), v.at(wm / 2.0, 0.021, 2.23)]; let (g, b) = (((deep - 6.5) * 10.0).round() as u8 * 16 + ((high - 2.0) * 8.0).round() as u8, ((wide - 4.0) * 40.0).round().clamp(0.0, 127.0) as u8 + 128 * k as u8); let i = (m.pos.len() / 3) as u32; for (p, r) in q.into_iter().zip([255, 0, 0, 255]) { m.vert(p, [v.at(0.0, 1.0, 0.0)[0] - v.o[0], v.at(0.0, 1.0, 0.0)[1] - v.o[1], 0.0], [r, g, b], MIRRORED); } m.idx.extend([i, i + 1, i + 2, i, i + 2, i + 3]); } for z in [1.285f32, 2.245] { v.boxed(m, 0.0, 0.017, z, wm, 0.026, 0.02, [255, 250, 240], LAMP); }
            for i in 0..t { let x = (i as f32 - (t - 1) as f32 / 2.0) * 0.8; self.put("fix-basin", v, x, 0.0, 0.0); self.put("fix-soap", v, x + 0.37, 0.0, 0.985); } self.block(v, 0.0, 0.21, t as f32 * 0.8, 0.42, 1.0);
            if k == 0 { let u = Spot { o: q(a + 0.06, mid, 0.0), d: [s.d[1], -s.d[0]] }; let t = (l / 0.76) as i32; for i in 0..t { let x = (i as f32 - (t - 1) as f32 / 2.0) * 0.76; self.put("fix-urinal", u, x, 0.0, 0.0); if i > 0 { u.boxed(&mut self.h.solid, x - 0.38, 0.275, 0.55, BOARD, 0.55, 0.9, board, SATIN); } } self.block(u, 0.0, 0.16, t as f32 * 0.76, 0.32, 1.2); }
            // (by the way out: towels, a bin under them, the drier)
            let f = Spot { o: q(0.0, -0.16, 0.0), d: [-s.d[0], -s.d[1]] }; self.put("fix-towel", f, -(c - e * 0.85), 0.0, 1.12); self.sized("fix-bin", f, -(c - e * 0.85), 0.02, 0.0, 1.6); self.put("fix-dryer", f, -(c - e * 1.35), 0.0, 1.12); self.block(f, -(c - e * 0.85), 0.14, 0.3, 0.28, 0.6);
            for y in [-0.8, -2.9, -deep + 0.9] { for f in [-1.0, 1.0] { let p = s.at(c + f * wide * 0.25, y, high - 0.1); self.down(p[0], p[1], p[2], true); } }
            // (over the door; beside it where the ceiling is low)
            let (x, z, w) = if high > 2.9 { (c, 2.63, 1.4) } else { (c + e * 1.06, 1.6, 0.88) }; s.boxed(&mut self.h.solid, x, 0.03, z - w * 0.15, w + 0.1, 0.06, w * 0.3, BLACK, SATIN); self.sign(s, x, 0.065, z, w, w / 4.0, 294 + k as u32);
        }
        for x in [-half, 0.0, half] { self.block(s, x, -deep / 2.0, 0.14, deep, high); } self.block(s, 0.0, -deep - 0.08, w, 0.16, high);
        s.boxed(&mut self.h.solid, 0.0, 0.05, 1.5, 1.6, 0.05, 0.56, BLACK, SATIN); self.sign(s, 0.0, 0.08, 1.78, 1.5, 0.5, 269);
    }
}
