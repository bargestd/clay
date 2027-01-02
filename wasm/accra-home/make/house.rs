//! The hero's house (Kobina, 1 Jan 2027: "our hero needs a house ... repurpose the building with id w879750057 into a nice 2 storey house with interior and furnished for our hero"; then:
//! "since it's a beach house, he should have his own boat docked and a jet ski"). After real two-storey houses of East Legon, Cantonments and the beach at Prampram: white rendered boxes, a flat
//! roof behind a parapet, a framed balcony with glass to the sea, dark slim windows, teak slats by the door, grey pavers, A wall of rammed
//! laterite by the porch. Made of the railway station's parts (accra-train station.rs) and furnished from the mall's packs; what neither has is in `things.rs`.
//! Axes: x along the house to the road (the gate is at +x), y away from the sea (the beach is at -y), z up from the ground floor. Nothing here runs in the game.
use accra_train::solid::V3;
use accra_train::station::{f::*, side, Door, Hole, Lamp, Part, Side, Station, C};

/// the house's outer walls, by their middles; the storeys: a floor to the next, a room's height; how far the ground is down
pub const X0: f32 = -10.0; pub const X1: f32 = 8.0; pub const Y0: f32 = -5.5; pub const Y1: f32 = 5.5; pub const UP: f32 = 3.3; pub const ROOM: f32 = 3.0; pub const DOWN: f32 = 0.45; pub const T: f32 = 0.25; pub const IN: f32 = 0.14;
/// as far as the drive goes, to the road
pub const CX1: f32 = 21.0;
/// as far as one may walk on the house's own floors (the road before it, the sand on its sea side)
pub const AREA: [f32; 4] = [-26.0, -24.0, 28.0, 20.0];
/// the stairs: from, to, their two sides; how many risers
pub const SX0: f32 = -0.45; pub const SX1: f32 = 4.14; pub const SY0: f32 = 4.2; pub const RISE: usize = 18;

pub const WHITE: C = [238, 236, 229]; pub const WARM: C = [226, 219, 205]; pub const SAGE: C = [176, 184, 166]; pub const BLUE: C = [150, 172, 184]; pub const SAND: C = [214, 197, 170]; pub const TEAK: C = [150, 94, 54]; pub const DARK: C = [36, 38, 41]; pub const BLACK: C = [20, 21, 23];
pub const STEELY: C = [178, 181, 184]; pub const STONE: C = [176, 171, 162]; pub const PAVE: C = [150, 148, 143]; pub const TILES: C = [212, 204, 190]; pub const PALE: C = [226, 224, 216]; pub const OAK: C = [168, 120, 76]; pub const CLAY: C = [188, 98, 54];
/// cloth, and a rug's pile (the mall's own numbers)
pub const CLOTH: u8 = 6; pub const PILE: u8 = 9; pub const MARBLE: u8 = 17; pub const GLASS: u8 = 32;

/// a floor one may stand on: an oblong, rising along x from z0 to z1
pub type Floor = [f32; 6];
pub struct House { pub st: Station, /** the things that stop a body: which of `st.things`, which of `blocks`, its width, depth and height as it stands unturned */ pub solid: Vec<[f32; 5]>, /** what stops a body: x0, y0, x1, y1, from and to what height */ pub blocks: Vec<[f32; 6]>, pub floors: Vec<Floor>, /** each door's height, in `st.doors`' order */ pub at: Vec<f32>, /** each room: its name, its oblong, its floor */ pub rooms: Vec<(&'static str, [f32; 4], f32)>, /** pots: x, y, the soil's height, how tall what grows in it is */ pub pots: Vec<[f32; 4]>, /** trees: x, y, size, which palm */ pub trees: Vec<[f32; 4]>, /** the room each mirror looks into (its ink's last number says which): a box, for the glass to show; then the glass itself: its middle, half its width and height, the way it looks (0 +x, 1 -x, 2 +y, 3 -y) (src/home/look.ts) */ pub mirrors: Vec<[f32; 12]> }
/// how wide and high each sort of leaf is modelled (src/work.rs has the same)
#[rustfmt::skip] pub mod leaf { pub const ROOM: u8 = 0; pub const FRONT: u8 = 1; pub const GLASS: u8 = 2; pub const FAN: u8 = 3; }
pub const LEAF: [[f32; 2]; 4] = [[0.86, 2.08], [1.18, 2.38], [1.5, 2.56], [0.0, 0.0]];

/// an opening in a wall, in the house's own x or y: from, to, sill, head; whether one goes through it
#[derive(Clone, Copy)] pub struct Gap { pub r: Hole, pub way: bool }
pub const fn way(a: f32, b: f32, head: f32) -> Gap { Gap { r: [a, b, 0.0, head], way: true } }
pub const fn light(a: f32, b: f32, sill: f32, head: f32) -> Gap { Gap { r: [a, b, sill, head], way: false } }

impl House {
    /// a wall along x (`along` 0) or y (1) at `at`, from `a` to `b`, standing on `z`; `plus` and `minus`: its faces to +y or +x and to -y or -x. `out`: which of them is outdoors (1, -1, 0 neither)
    #[allow(clippy::too_many_arguments)]
    pub fn wall(&mut self, along: u8, at: f32, a: f32, b: f32, z: f32, high: f32, out: i8, gaps: &[Gap], plus: Side, minus: Side) {
        let t = if out != 0 { T } else { IN }; let (a0, b0) = (a - t * 0.5, b + t * 0.5);
        // (the station's wall has its first side to its left: the way it is walked puts the outdoors there)
        let left_is_plus = out >= 0; let forward = (along == 0) == left_is_plus; let (p, q) = if forward { (a0, b0) } else { (b0, a0) }; let pt = |s: f32| if along == 0 { [s, at] } else { [at, s] };
        let holes: Vec<Hole> = gaps.iter().map(|g| { let (u, v) = ((g.r[0] - p).abs(), (g.r[1] - p).abs()); [u.min(v), u.max(v), g.r[2] + z, g.r[3] + z] }).collect();
        let (l, r) = if left_is_plus { (plus, minus) } else { (minus, plus) }; self.st.wall(out == 0, pt(p), pt(q), t, [z, z + high], &holes, Some(l), Some(r)); self.turn(out == 0, &holes, [z, z + high]);
        // (what stops one: the wall between its openings, and over the ones gone through)
        let mut cuts: Vec<(f32, f32, f32)> = gaps.iter().filter(|g| g.way).map(|g| (g.r[0], g.r[1], g.r[3])).collect(); cuts.sort_by(|a, b| a.0.total_cmp(&b.0)); let h = t * 0.5;
        let mut put = |u: f32, v: f32, z0: f32, z1: f32| { if v - u > 0.01 { self.blocks.push(if along == 0 { [u, at - h, v, at + h, z0, z1] } else { [at - h, u, at + h, v, z0, z1] }); } }; let mut s = a0;
        for (u, v, head) in &cuts { put(s, *u, z, z + high); put(*u, *v, z + head, z + high); s = *v; } put(s, b0, z, z + high);
        // skirting along its sides indoors, in short lengths, each lit where it is
        let mut runs = vec![]; let mut s = a; for (u, v, _) in &cuts { runs.push((s, *u - 0.06)); s = *v + 0.06; } for g in gaps.iter().filter(|g| !g.way && g.r[2] < 0.09) { let mut n = vec![]; for (a, b) in runs.drain(..) { if g.r[1] < a || g.r[0] > b { n.push((a, b)); } else { n.push((a, g.r[0])); n.push((g.r[1], b)); } } runs = n; } runs.push((s, b));
        for sgn in [1.0f32, -1.0] { if out as f32 == sgn { continue; } if (if sgn > 0.0 { plus.f } else { minus.f }) == PORCELAIN { continue; } for (u, v) in &runs { let mut s = *u; while s < v - 0.02 { let e = (s + 0.6).min(*v); let (n, f) = (at + sgn * h, at + sgn * (h + 0.014)); let m = &mut self.st.rooms; let (z0, z1) = (z + 0.001, z + 0.085);
            let k = m.ink(WHITE, SATIN); let p = |s: f32, o: f32, z: f32| if along == 0 { [s, o, z] } else { [o, s, z] }; let mut front = [p(s, f, z0), p(e, f, z0), p(e, f, z1), p(s, f, z1)]; let mut top = [p(s, f, z1), p(e, f, z1), p(e, n, z1), p(s, n, z1)]; if (along == 0) == (sgn > 0.0) { front.reverse(); top.reverse(); } m.s.face(&front, k); m.s.face(&top, k); s = e; } } }
    }
    /// the openings' own sides, which the station's wall makes last, face into the wall: turned to face the opening
    fn turn(&mut self, rooms: bool, holes: &[Hole], z: [f32; 2]) { let n: usize = holes.iter().map(|h| 2 + (h[3] < z[1]) as usize + (h[2] > z[0] + 0.05) as usize).sum(); let m = if rooms { &mut self.st.rooms } else { &mut self.st.out }; let (v, i) = (m.s.n.len() - n * 12, m.s.i.len() - n * 6); for q in &mut m.s.n[v..] { *q = -*q; } for t in m.s.i[i..].chunks_exact_mut(3) { t.swap(1, 2); } }
    /// a window in a wall made by `wall`, its glass set back 5 cm from the wall's outer face
    pub fn window(&mut self, along: u8, at: f32, g: Gap, z: f32, n: usize, out: f32, frost: bool) { let o = out * 0.05; let r = [g.r[0], g.r[1], g.r[2] + z, g.r[3] + z]; if (along == 0) == (out < 0.0) { let (p, d) = if along == 0 { ([0.0, at + o], [1.0, 0.0]) } else { ([at + o, 0.0], [0.0, 1.0]) }; self.st.window(p, d, r, n, DARK, frost); } else { let (p, d) = if along == 0 { ([0.0, at + o], [-1.0, 0.0]) } else { ([at + o, 0.0], [0.0, -1.0]) }; self.st.window(p, d, [-r[1], -r[0], r[2], r[3]], n, DARK, frost); }
        let (u, v, w) = (g.r[0], g.r[1], at + o); self.blocks.push(if along == 0 { [u, w - 0.05, v, w + 0.05, r[2], r[3]] } else { [w - 0.05, u, w + 0.05, v, r[2], r[3]] }); }
    /// a wide opening to the terrace or the balcony: a light that stays at either end and two that slide behind them from the middle
    pub fn slider(&mut self, y: f32, a: f32, b: f32, z: f32, head: f32) { let w = (b - a) / 4.0; let fixed = |s: f32| light(s, s + w, 0.0, head); self.window(0, y, fixed(a), z, 1, -1.0, false); self.window(0, y, fixed(b - w), z, 1, -1.0, false);
        let m = &mut self.st.out; for (lo, hi) in [([a + w, y - 0.02, z + 0.001], [b - w, y + 0.1, z + 0.012]), ([a + w, y - 0.02, z + head - 0.04], [b - w, y + 0.1, z + head])] { m.boxed(lo, hi, 0.0, DARK, ANODISED); }
        self.door(leaf::GLASS, [a + w, y + 0.02], [1.0, 0.0], w, z); self.door(leaf::GLASS, [b - w, y + 0.02], [-1.0, 0.0], w, z); }
    pub fn door(&mut self, kind: u8, o: [f32; 2], d: [f32; 2], w: f32, z: f32) { self.st.doors.push(Door { kind, o: [o[0], o[1], z], d, w, own: 0 }); self.at.push(z); }
    /// a room's door in an opening of `wall`, its frame round it; `from`: the end its hinges are at (0 the lesser, 1 the greater)
    pub fn hung(&mut self, along: u8, at: f32, g: Gap, z: f32, from: u8) { let (a, b, head) = (g.r[0], g.r[1], g.r[3]); let m = &mut self.st.rooms; let h = IN * 0.5 + 0.02; let mut put = |u0: f32, u1: f32, z0: f32, z1: f32, p: f32| { let (lo, hi) = (at - p, at + p); m.boxed(if along == 0 { [u0, lo, z0] } else { [lo, u0, z0] }, if along == 0 { [u1, hi, z1] } else { [hi, u1, z1] }, 0.004, WHITE, SATIN); };
        put(a - 0.055, a + 0.014, z, z + head + 0.055, h); put(b - 0.014, b + 0.055, z, z + head + 0.055, h); put(a + 0.014, b - 0.014, z + head - 0.014, z + head + 0.055, h);
        let w = b - a - 0.034; let s = if from == 0 { a + 0.017 } else { b - 0.017 }; let (o, d) = (if along == 0 { [s, at] } else { [at, s] }, if from == 0 { 1.0 } else { -1.0 }); self.door(leaf::ROOM, o, if along == 0 { [d, 0.0] } else { [0.0, d] }, w, z); }
    /// an opening with no door: a teak lining
    pub fn cased(&mut self, along: u8, at: f32, g: Gap, z: f32) { let (a, b, head) = (g.r[0], g.r[1], g.r[3]); let h = IN * 0.5 + 0.012; let m = &mut self.st.rooms; let mut put = |u0: f32, u1: f32, z0: f32, z1: f32| { m.boxed(if along == 0 { [u0, at - h, z0] } else { [at - h, u0, z0] }, if along == 0 { [u1, at + h, z1] } else { [at + h, u1, z1] }, 0.003, TEAK, WOOD); }; put(a - 0.01, a + 0.025, z, z + head); put(b - 0.025, b + 0.01, z, z + head); put(a - 0.01, b + 0.01, z + head - 0.025, z + head + 0.01); }
    /// a room: its floor, its ceiling, its lamps in rows let into the ceiling, and its name
    #[allow(clippy::too_many_arguments)]
    pub fn room(&mut self, name: &'static str, r: [f32; 4], z: f32, c: C, f: u8, lamps: (usize, usize), cd: f32) { self.st.floor(r[0], r[1], r[2], r[3], z, c, f); self.st.over(r[0], r[1], r[2], r[3], z + ROOM); self.rooms.push((name, r, z)); let (w, d) = ((r[2] - r[0]) / lamps.0.max(1) as f32, (r[3] - r[1]) / lamps.1.max(1) as f32); for i in 0..lamps.0 { for j in 0..lamps.1 { self.down(r[0] + w * (i as f32 + 0.5), r[1] + d * (j as f32 + 0.5), z + ROOM, cd); } } }
    /// a round lamp let into a ceiling
    pub fn down(&mut self, x: f32, y: f32, z: f32, cd: f32) { let m = &mut self.st.rooms; m.lathe([x, y, z + 0.01], [0.0, 0.0, -1.0], &[[0.0, 0.075], [0.016, 0.075], [0.016, 0.055], [0.011, 0.053]], WHITE, SATIN); m.lathe([x, y, z], [0.0, 0.0, -1.0], &[[0.0015, 0.054], [0.0015, 0.0]], [255, 244, 226], LAMP); self.st.lamps.push(Lamp { o: [x, y, z - 0.02], d: [0.0, 0.0, -1.0], half: [0.06, 0.06], cd, night: false }); }
    /// a lamp outdoors, by night: let into a soffit, or a small box on a wall that looks `d`
    pub fn dusk(&mut self, o: V3, d: V3, cd: f32) { let m = &mut self.st.out; if d[2] < -0.5 { m.lathe([o[0], o[1], o[2] + 0.01], d, &[[0.0, 0.07], [0.014, 0.07], [0.014, 0.05], [0.01, 0.05]], DARK, SATIN); m.lathe(o, d, &[[0.0015, 0.051], [0.0015, 0.0]], [255, 236, 206], NIGHT); } else { let e = |k: f32, r: f32| -> (V3, V3) { let mut lo = [o[0], o[1], o[2] - 0.11 * r]; let mut hi = [o[0], o[1], o[2] + 0.11 * r]; for i in 0..2 { if d[i] != 0.0 { lo[i] = o[i].min(o[i] + d[i] * k); hi[i] = o[i].max(o[i] + d[i] * k); } else { lo[i] -= 0.05 * r; hi[i] += 0.05 * r; } } (lo, hi) }; let (a, b) = e(0.09, 1.0); m.boxed(a, b, 0.004, DARK, SATIN); let (a, b) = e(0.094, 0.82); m.boxed(a, b, 0.0, [255, 236, 206], NIGHT); }
        self.st.lamps.push(Lamp { o: [o[0] + d[0] * 0.12, o[1] + d[1] * 0.12, o[2] + d[2] * 0.03], d, half: [0.05, 0.05], cd, night: true }); }
    /// something of the mall's, and how much of the floor it takes up (`solid`)
    pub fn put(&mut self, name: &'static str, x: f32, y: f32, z: f32, turn: f32) { self.dyed(name, x, y, z, turn, [0, 0, 0]); }
    pub fn dyed(&mut self, name: &'static str, x: f32, y: f32, z: f32, turn: f32, c: C) { let q = size(name); let t = turn.to_radians(); self.st.dyed(name, x, y, z, t, c); if q[1] > 0.3 && (z - (z / UP).round() * UP).abs() < 0.05 { let (w, d) = (q[0] * t.cos().abs() + q[2] * t.sin().abs(), q[0] * t.sin().abs() + q[2] * t.cos().abs()); self.solid.push([self.st.things.len() as f32 - 1.0, self.blocks.len() as f32, q[0], q[2], q[1]]); self.blocks.push([x - w * 0.5 + 0.03, y - d * 0.5 + 0.03, x + w * 0.5 - 0.03, y + d * 0.5 - 0.03, z, z + q[1]]); } }
    pub fn block(&mut self, lo: V3, hi: V3) { self.blocks.push([lo[0], lo[1], hi[0], hi[1], lo[2], hi[2]]); }
    /// a balustrade of glass: a rail on top, a shoe at its foot
    pub fn glass_rail(&mut self, a: [f32; 2], b: [f32; 2], z: f32, high: f32, inside: bool) { let m = if inside { &mut self.st.rooms } else { &mut self.st.out }; let l = (b[0] - a[0]).hypot(b[1] - a[1]); let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let (ex, ey) = ([d[0], d[1], 0.0], [-d[1], d[0], 0.0]); let n = (l / 1.3).ceil().max(1.0); let k = m.ink(if inside { TEAK } else { STEELY }, if inside { WOOD } else { BRUSH }); let s = m.ink(DARK, ANODISED); let o = [a[0], a[1], z];
        m.s.cuboid_at(ex, ey, [0.0, 0.0, 1.0], o, [0.0, -0.03, high - 0.035], [l, 0.03, high], 0.006, k); m.s.cuboid_at(ex, ey, [0.0, 0.0, 1.0], o, [0.0, -0.025, 0.0], [l, 0.025, 0.07], 0.003, s);
        let g = self.st.glass.ink([255; 3], GLASS); for i in 0..n as usize { let (u, v) = (l / n * i as f32 + 0.008, l / n * (i + 1) as f32 - 0.008); let p = |s: f32, z1: f32| [a[0] + d[0] * s, a[1] + d[1] * s, z + z1]; self.st.glass.s.face(&[p(u, 0.06), p(v, 0.06), p(v, high - 0.03), p(u, high - 0.03)], g); }
        self.blocks.push([a[0].min(b[0]) - 0.04, a[1].min(b[1]) - 0.04, a[0].max(b[0]) + 0.04, a[1].max(b[1]) + 0.04, z, z + high]); }
}
/// how large a thing of the mall's is (src/mall/home.json, goods.json)
pub fn size(name: &str) -> [f32; 3] { for s in [include_str!("../../../src/mall/home.json"), include_str!("../../../src/mall/goods.json")] { let k = format!("\"{name}\""); let mut from = 0; while let Some(i) = s[from..].find(&k) { let t = &s[from + i..(from + i + 400).min(s.len())]; if let Some(j) = t.find("\"size\"") { if t[..j].matches("\"id\"").count() == 0 { let a = t[j..].find('[').unwrap() + j; let b = t[a..].find(']').unwrap() + a; let v: Vec<f32> = t[a + 1..b].split(',').map(|q| q.trim().parse().unwrap()).collect(); return [v[0], v[1], v[2]]; } } from += i + k.len(); } }
    match name { "fix-wc" => [0.4, 0.9, 0.66], "fix-basin" => [0.5, 0.9, 0.42], n if n.starts_with("fix-") => [0.2, 0.2, 0.1], _ => panic!("no size for {name}") } }

const OUT: Side = side(WHITE, RENDER); const PAINT1: Side = side(WARM, PAINT); const PALEW: Side = side(WHITE, PAINT);
const fn tiled(c: C) -> Side { side(c, PORCELAIN) }

fn ground(h: &mut House) {
    let z = 0.0; let (s, n, w, e) = (Y0 + T * 0.5, Y1 - T * 0.5, X0 + T * 0.5, X1 - T * 0.5); let i = IN * 0.5; let (k, bath, wc, lau) = (PALEW, tiled([206, 214, 208]), tiled([196, 206, 212]), tiled(PALE));
    // outdoors
    let (fix, big) = (light(-2.5, -0.9, 0.0, 2.56), Gap { r: [0.4, 6.4, 0.0, 2.56], way: true }); let dine = Gap { r: [-8.9, -4.1, 0.0, 2.56], way: true };
    h.wall(0, Y0, X0, X1, z, UP, -1, &[dine, fix, big], PAINT1, OUT); h.slider(Y0, 0.4, 6.4, z, 2.56); h.slider(Y0, -8.9, -4.1, z, 2.56); h.window(0, Y0, fix, z, 1, -1.0, false);
    let (kw, bw) = (light(-3.3, -1.5, 1.08, 2.3), light(1.3, 3.5, 0.6, 2.4)); h.wall(1, X0, Y0, Y1, z, UP, -1, &[kw, bw], k, OUT); h.window(1, X0, kw, z, 2, -1.0, false); h.window(1, X0, bw, z, 2, -1.0, false);
    let (b2, ba, la, wci) = (light(-8.8, -6.8, 0.6, 2.4), light(-4.75, -4.05, 1.6, 2.3), light(-2.85, -2.15, 1.5, 2.3), light(6.0, 6.8, 1.6, 2.3)); h.wall(0, Y1, X0, X1, z, UP, 1, &[b2, ba, la, wci], OUT, PALEW); h.window(0, Y1, b2, z, 2, 1.0, false); for g in [ba, la, wci] { h.window(0, Y1, g, z, 1, 1.0, true); }
    let (front, lite, lw) = (way(0.70, 1.94, 2.42), light(2.1, 2.5, 0.1, 2.42), light(-4.5, -1.5, 0.5, 2.42)); h.wall(1, X1, Y0, Y1, z, UP, 1, &[lw, front, lite], OUT, PAINT1); h.window(1, X1, lw, z, 3, 1.0, false); h.window(1, X1, lite, z, 1, 1.0, false);
    { let m = &mut h.st.out; for (a, b, c, d) in [(0.66f32, 0.72f32, 0.0f32, 2.46f32), (1.92, 1.98, 0.0, 2.46), (0.72, 1.92, 2.40, 2.46)] { m.boxed([X1 - 0.09, a, c], [X1 + 0.14, b, d], 0.004, DARK, ANODISED); } } h.door(leaf::FRONT, [X1 + 0.03, 0.73], [0.0, 1.0], 1.18, z);
    // indoors
    let (kd, open) = (way(-4.6, -3.7, 2.1), way(1.6, 4.0, 2.5)); h.wall(0, -0.4, X0, X1, z, ROOM, 0, &[kd, open], PAINT1, PAINT1); h.hung(0, -0.4, kd, z, 0); h.cased(0, -0.4, open, z);
    let arch = way(-4.5, -1.6, 2.6); h.wall(1, -3.2, Y0, -0.4, z, ROOM, 0, &[arch], PAINT1, PALEW); h.cased(1, -3.2, arch, z);
    let (gd, en) = (way(-0.2, 0.7, 2.1), way(2.0, 2.8, 2.1)); h.wall(1, -5.4, -0.4, Y1, z, ROOM, 0, &[gd, en], bath, side(SAGE, PAINT)); h.hung(1, -5.4, gd, z, 1); h.hung(1, -5.4, en, z, 0);
    let ld = way(-2.95, -2.1, 2.1); h.wall(0, 1.1, -5.4, -1.6, z, ROOM, 0, &[ld], lau, PAINT1); h.hung(0, 1.1, ld, z, 0); h.wall(1, -3.4, 1.1, Y1, z, ROOM, 0, &[], lau, bath);
    let pass = way(-0.25, 0.95, 2.4); h.wall(1, -1.6, -0.4, Y1, z, ROOM, 0, &[pass], PAINT1, lau); h.cased(1, -1.6, pass, z);
    let wd = way(4.95, 5.75, 2.1); h.wall(1, 4.6, 2.9, Y1, z, ROOM, 0, &[], wc, PAINT1); h.wall(0, 2.9, 4.6, X1, z, ROOM, 0, &[wd], wc, PAINT1); h.hung(0, 2.9, wd, z, 0);
    // floors, ceilings, lamps
    h.room("Living room", [-3.2 + i, s, e, -0.4 - i], z, TILES, TILE, (5, 2), 620.0); h.room("Kitchen", [w, s, -3.2 - i, -0.4 - i], z, TILES, TILE, (4, 3), 560.0); h.room("Guest bedroom", [w, -0.4 + i, -5.4 - i, n], z, OAK, WOOD, (2, 2), 520.0);
    h.room("Guest bathroom", [-5.4 + i, 1.1 + i, -3.4 - i, n], z, STONE, TILE, (1, 2), 420.0); h.room("Laundry", [-3.4 + i, 1.1 + i, -1.6 - i, n], z, STONE, TILE, (1, 2), 420.0); h.room("Passage", [-5.4 + i, -0.4 + i, -1.6 - i, 1.1 - i], z, TILES, TILE, (2, 1), 380.0); h.room("Cloakroom", [4.6 + i, 2.9 + i, e, n], z, STONE, TILE, (2, 1), 420.0);
    h.st.floor(-1.6 + i, -0.4 + i, 4.6 - i, n, z, TILES, TILE); h.st.floor(4.6 - i, -0.4 + i, e, 2.9 - i, z, TILES, TILE); h.rooms.push(("Hall", [-1.6 + i, -0.4 + i, e, n], z)); let c = z + ROOM; h.st.over(-1.6 + i, -0.4 + i, 4.6 - i, SY0, c); h.st.over(4.6 - i, -0.4 + i, e, 2.9 - i, c); h.st.over(-1.6 + i, SY0, SX0, n, c); h.st.over(SX1, SY0, 4.6 - i, n, c);
    for (x, y) in [(-0.4f32, 1.2f32), (1.6, 1.2), (3.6, 1.2), (5.5, 1.2), (7.1, 1.2), (1.6, 3.2), (3.6, 3.2), (-1.0, 3.2)] { h.down(x, y, c, 480.0); }
    // (the thresholds under the openings' walls)
    for (a, b) in [([-4.6f32, -0.4 - i], [-3.7f32, -0.4 + i]), ([1.6, -0.4 - i], [4.0, -0.4 + i]), ([-3.2 - i, -4.5], [-3.2 + i, -1.6]), ([-5.4 - i, -0.2], [-5.4 + i, 0.7]), ([-5.4 - i, 2.0], [-5.4 + i, 2.8]), ([-2.95, 1.1 - i], [-2.1, 1.1 + i]), ([-1.6 - i, -0.25], [-1.6 + i, 0.95]), ([4.95, 2.9 - i], [5.75, 2.9 + i])] { h.st.rooms.pane([[a[0], a[1], z], [b[0], a[1], z], [b[0], b[1], z], [a[0], b[1], z]], TILES, TILE); }
    for (x0, x1, y0, y1) in [(0.4f32, 6.4f32, Y0 - 0.125, s), (-8.9, -4.1, Y0 - 0.125, s), (-2.5, -0.9, Y0 - 0.125, s)] { h.st.out.pane([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], STONE, CONCRETE); } h.st.out.pane([[e, 0.7, z], [X1 + 0.13, 0.7, z], [X1 + 0.13, 1.94, z], [e, 1.94, z]], STONE, CONCRETE);
    h.floors.push([X0 - 0.13, Y0 - 0.13, X1 + 0.13, Y1 + 0.13, 0.0, 0.0]);
}
fn stairs(h: &mut House) {
    let (n, going, rise) = (RISE - 1, (SX1 - SX0) / (RISE - 1) as f32, UP / RISE as f32); let y1 = Y1 - T * 0.5; let m = &mut h.st.rooms; let y0 = SY0 + 0.05;
    for k in 0..n { let (x, z) = (SX0 + going * k as f32, rise * (k + 1) as f32); m.boxed([x - 0.025, y0 - 0.02, z - 0.04], [x + going, y1, z], 0.005, OAK, WOOD); m.boxed([x, y0, z - rise], [x + 0.02, y1, z - 0.04], 0.0, WHITE, SATIN);
        // (what is under the flight, closed: its side to the hall)
        m.pane([[x, y0, 0.0], [x + going, y0, 0.0], [x + going, y0, z - 0.04], [x, y0, z - 0.04]], WHITE, PAINT); }
    m.boxed([SX1, y0, UP - rise], [SX1 + 0.02, y1, UP - 0.02], 0.0, WHITE, SATIN); m.pane([[SX1, y1, 0.0], [SX1, y0, 0.0], [SX1, y0, 3.0], [SX1, y1, 3.0]], WHITE, PAINT); m.pane([[SX1, y0, 0.0], [SX1, y1, 0.0], [SX1, y1, ROOM], [SX1, y0, ROOM]], WHITE, PAINT);
    // its rail: glass that climbs with it, teak on top
    let g = h.st.glass.ink([255; 3], GLASS); let slope = UP / (SX1 - SX0 + going); let top = |x: f32| (x - SX0 + going) * slope; let end = 3.0f32; let steps = 5; for k in 0..steps { let (a, b) = (SX0 + 0.05 + (end - SX0) / steps as f32 * k as f32, SX0 + 0.04 + (end - SX0) / steps as f32 * (k + 1) as f32); h.st.glass.s.face(&[[a, SY0 + 0.02, top(a) + 0.02], [b, SY0 + 0.02, top(b) + 0.02], [b, SY0 + 0.02, top(b) + 0.9], [a, SY0 + 0.02, top(a) + 0.9]], g); }
    let m = &mut h.st.rooms; m.bar([SX0 + 0.02, SY0 + 0.02, top(SX0 + 0.02) + 0.92], [end, SY0 + 0.02, top(end) + 0.92], 0.055, TEAK, WOOD); m.boxed([SX0 - 0.03, SY0 - 0.02, 0.0], [SX0 + 0.05, SY0 + 0.06, 1.2], 0.006, TEAK, WOOD);
    for k in 0..12 { let (a, b) = (SX0 + 0.38 * k as f32, SX0 + 0.38 * (k + 1) as f32); let z = top(a); h.blocks.push([a, SY0 - 0.02, b.min(SX1), SY0 + 0.06, if k > 6 { 0.0 } else { 0.0 }, (z + 1.05).min(ROOM)]); }
    h.floors.push([SX0 - going, SY0, SX1, Y1, 0.0, UP]); h.block([SX1 - 0.02, SY0, 0.0], [SX1 + 0.05, Y1, 2.4]);
    // (under it nobody goes: the closed side and the end wall keep them out)
}
fn upper(h: &mut House) {
    let z = UP; let (s, n, w, e) = (Y0 + T * 0.5, Y1 - T * 0.5, X0 + T * 0.5, X1 - T * 0.5); let i = IN * 0.5; let (fam, mas) = (tiled([214, 206, 190]), tiled([188, 196, 196])); let (sand, blue, sage) = (side(SAND, PAINT), side(BLUE, PAINT), side(SAGE, PAINT));
    let (den, mb, b2) = (Gap { r: [-2.5, 1.3, 0.0, 2.56], way: true }, Gap { r: [2.9, 7.1, 0.0, 2.56], way: true }, light(-8.6, -5.0, 0.5, 2.4));
    h.wall(0, Y0, X0, X1, z, UP, -1, &[den, mb, b2], PALEW, OUT); h.slider(Y0, -2.5, 1.3, z, 2.56); h.slider(Y0, 2.9, 7.1, z, 2.56); h.window(0, Y0, b2, z, 3, -1.0, false);
    let (w2, w3) = (light(-4.1, -2.1, 0.8, 2.3), light(1.3, 3.5, 0.6, 2.4)); h.wall(1, X0, Y0, Y1, z, UP, -1, &[w2, w3], PALEW, OUT); h.window(1, X0, w2, z, 2, -1.0, false); h.window(1, X0, w3, z, 2, -1.0, false);
    let (b3, fb, st, mw) = (light(-8.8, -6.8, 0.6, 2.4), light(-4.5, -3.5, 1.6, 2.3), light(0.6, 3.4, 0.5, 2.6), light(6.2, 7.2, 1.6, 2.3)); h.wall(0, Y1, X0, X1, z, UP, 1, &[b3, fb, st, mw], OUT, PALEW); h.window(0, Y1, b3, z, 2, 1.0, false); h.window(0, Y1, st, z, 3, 1.0, false); for g in [fb, mw] { h.window(0, Y1, g, z, 1, 1.0, true); }
    let me = light(-4.5, -1.5, 0.5, 2.42); h.wall(1, X1, Y0, Y1, z, UP, 1, &[me], OUT, PALEW); h.window(1, X1, me, z, 3, 1.0, false);
    let (d2, dd, dm, ddr) = (way(-4.9, -4.0, 2.1), way(-1.5, -0.6, 2.1), way(2.7, 3.6, 2.1), way(6.3, 7.2, 2.1)); h.wall(0, -0.4, X0, X1, z, ROOM, 0, &[d2, dd, dm, ddr], PALEW, PALEW); h.hung(0, -0.4, d2, z, 0); h.hung(0, -0.4, dd, z, 1); h.hung(0, -0.4, dm, z, 0); h.hung(0, -0.4, ddr, z, 1);
    h.wall(1, -3.2, Y0, -0.4, z, ROOM, 0, &[], side(DARK, PAINT), blue); h.wall(1, 2.0, Y0, -0.4, z, ROOM, 0, &[], sand, PALEW);
    let d3 = way(-0.2, 0.7, 2.1); h.wall(1, -5.4, -0.4, Y1, z, ROOM, 0, &[d3], fam, sage); h.hung(1, -5.4, d3, z, 1);
    let df = way(-4.25, -3.4, 2.1); h.wall(0, 1.1, -5.4, -2.6, z, ROOM, 0, &[df], fam, PALEW); h.hung(0, 1.1, df, z, 0); h.wall(1, -2.6, 1.1, Y1, z, ROOM, 0, &[], PALEW, fam);
    h.wall(1, 5.4, -0.4, Y1, z, ROOM, 0, &[], mas, PALEW); let db = way(6.2, 7.0, 2.1); h.wall(0, 2.4, 5.4, X1, z, ROOM, 0, &[db], mas, sand); h.hung(0, 2.4, db, z, 0);
    h.room("Bedroom two", [w, s, -3.2 - i, -0.4 - i], z, OAK, WOOD, (3, 2), 520.0); h.room("Den", [-3.2 + i, s, 2.0 - i, -0.4 - i], z, OAK, WOOD, (3, 2), 460.0); h.room("His bedroom", [2.0 + i, s, e, -0.4 - i], z, OAK, WOOD, (3, 2), 520.0); h.room("Bedroom three", [w, -0.4 + i, -5.4 - i, n], z, OAK, WOOD, (2, 2), 520.0);
    h.room("Family bathroom", [-5.4 + i, 1.1 + i, -2.6 - i, n], z, STONE, TILE, (2, 2), 380.0); h.room("His bathroom", [5.4 + i, 2.4 + i, e, n], z, STONE, TILE, (2, 2), 380.0); h.room("Dressing room", [5.4 + i, -0.4 + i, e, 2.4 - i], z, OAK, WOOD, (2, 2), 360.0);
    // the landing, round the stairs' opening
    let c = z + ROOM; h.st.floor(-5.4 + i, -0.4 + i, -2.6 - i, 1.1 - i, z, OAK, WOOD); h.st.floor(-2.6 - i, -0.4 + i, 5.4 - i, SY0, z, OAK, WOOD); h.st.floor(-2.6 + i, SY0, SX0, n, z, OAK, WOOD); h.st.floor(SX1, SY0, 5.4 - i, n, z, OAK, WOOD); h.st.over(-5.4 + i, -0.4 + i, -2.6 + i, 1.1 - i, c); h.st.over(-2.6 + i, -0.4 + i, 5.4 - i, n, c); h.rooms.push(("Landing", [-5.4 + i, -0.4 + i, 5.4 - i, n], z));
    for (x, y) in [(-4.6f32, 0.35f32), (-3.0, 0.35), (-1.2, 0.35), (0.8, 0.35), (2.8, 0.35), (4.6, 0.35), (-1.0, 2.6), (1.4, 2.6), (3.8, 2.6), (1.4, 4.8), (3.4, 4.8)] { h.down(x, y, c, 440.0); }
    for (a, b) in [([-4.9f32, -0.4 - i], [-4.0f32, -0.4 + i]), ([-1.5, -0.4 - i], [-0.6, -0.4 + i]), ([2.7, -0.4 - i], [3.6, -0.4 + i]), ([6.3, -0.4 - i], [7.2, -0.4 + i]), ([-5.4 - i, -0.2], [-5.4 + i, 0.7]), ([-4.25, 1.1 - i], [-3.4, 1.1 + i]), ([6.2, 2.4 - i], [7.0, 2.4 + i])] { h.st.rooms.pane([[a[0], a[1], z], [b[0], a[1], z], [b[0], b[1], z], [a[0], b[1], z]], OAK, WOOD); }
    for (x0, x1) in [(-2.5f32, 1.3f32), (2.9, 7.1)] { h.st.out.pane([[x0, Y0 - 0.125, z], [x1, Y0 - 0.125, z], [x1, s, z], [x0, s, z]], STONE, CONCRETE); }
    // (the edge of the floor round the opening, and its rails)
    let m = &mut h.st.rooms; m.pane([[SX0, SY0, ROOM], [SX1, SY0, ROOM], [SX1, SY0, UP], [SX0, SY0, UP]].map(|q| [q[0], q[1] + 0.001, q[2]]).iter().rev().copied().collect::<Vec<_>>().try_into().unwrap(), WHITE, PAINT); m.pane([[SX0, SY0, ROOM], [SX0, n, ROOM], [SX0, n, UP], [SX0, SY0, UP]], WHITE, PAINT);
    h.glass_rail([SX0 - 0.03, SY0 - 0.04], [SX1, SY0 - 0.04], UP, 1.02, true); h.glass_rail([SX0 - 0.04, SY0 - 0.04], [SX0 - 0.04, n], UP, 1.02, true);
    for r in [[X0 - 0.13, Y0 - 0.13, X1 + 0.13, SY0], [X0 - 0.13, SY0, SX0 - 0.01, Y1], [SX1 - 0.01, SY0, X1, Y1]] { h.floors.push([r[0], r[1], r[2], r[3], UP, UP]); }
}
/// the roof, the balcony and the white frame round it, the porch and the terrace
fn outside(h: &mut House) {
    let (xa, xb, ya, yb) = (X0 - T * 0.5, X1 + T * 0.5, Y0 - T * 0.5, Y1 + T * 0.5); let top = 2.0 * UP;
    // the foot of the walls: a band of grey stone, proud of the render, where it is seen over the ground
    { let m = &mut h.st.out; let d = 0.02; for (a, b) in [([xa - d, yb], [xb + d, yb + d]), ([xa - d, ya - d], [xa, yb]), ([xb, ya - d], [xb + d, -0.5]), ([xb, 3.3], [xb + d, yb])] { m.big([a[0], a[1], -DOWN], [b[0], b[1], -0.02], 16, [118, 114, 108], CONCRETE); } }
    // the roof: pale screed, a parapet, a coping of dark metal
    { let m = &mut h.st.out; m.pane([[xa, ya, top + 0.05], [xb, ya, top + 0.05], [xb, yb, top + 0.05], [xa, yb, top + 0.05]], [186, 182, 172], CONCRETE); let (p, t) = (top + 0.65, 0.2); for (lo, hi) in [([xa, ya], [xb, ya + t]), ([xa, yb - t], [xb, yb]), ([xa, ya + t], [xa + t, yb - t]), ([xb - t, ya + t], [xb, yb - t])] { m.big([lo[0], lo[1], top], [hi[0], hi[1], p], 48, WHITE, RENDER); m.boxed([lo[0] - 0.03, lo[1] - 0.03, p], [hi[0] + 0.03, hi[1] + 0.03, p + 0.04], 0.0, DARK, SATIN); } 
        // (on it: the water tank on its stand, the sun's panels, the air conditioners)
        m.lathe([-7.6, 3.6, top + 0.55], [0.0, 0.0, 1.0], &[[0.0, 0.0], [0.0, 0.62], [0.1, 0.66], [0.5, 0.66], [0.54, 0.64], [0.9, 0.64], [0.94, 0.66], [1.1, 0.64], [1.34, 0.3], [1.36, 0.22], [1.44, 0.22], [1.44, 0.0]], [30, 31, 33], SATIN); for (x, y) in [(-8.05f32, 3.15f32), (-7.15, 3.15), (-8.05, 4.05), (-7.15, 4.05)] { m.bar([x, y, top + 0.05], [x, y, top + 0.5], 0.06, STEELY, GALV); } m.boxed([-8.3, 2.9, top + 0.48], [-6.9, 4.3, top + 0.55], 0.0, STEELY, GALV);
        for k in 0..8 { let x = -4.6 + 1.1 * (k % 4) as f32; let y = -2.9 + 2.3 * (k / 4) as f32; let (a, b) = ([x, y, top + 0.16], [x + 1.04, y + 1.72, top + 0.46]); let q = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]]; m.pane(q, [20, 26, 44], SOLAR); let r = q.map(|p| [p[0], p[1], p[2] - 0.035]); m.pane([r[3], r[2], r[1], r[0]], STEELY, GALV); for e in 0..4 { let j = (e + 1) % 4; let id = m.ink(STEELY, ANODISED); m.s.face(&[r[e], r[j], q[j], q[e]], id); } for (u, v) in [(x + 0.1, y + 1.6), (x + 0.94, y + 1.6)] { m.bar([u, v, top + 0.05], [u, v, top + 0.42], 0.035, STEELY, GALV); } }
        for (x, y) in [(2.0f32, 3.2f32), (3.2, 3.2), (4.4, 3.2), (5.6, 3.2)] { m.boxed([x, y, top + 0.13], [x + 0.84, y + 0.32, top + 0.75], 0.012, PALE, SATIN); m.lathe([x + 0.34, y, top + 0.44], [0.0, -1.0, 0.0], &[[0.0, 0.25], [0.012, 0.25], [0.012, 0.22], [0.002, 0.2], [0.002, 0.0]], DARK, SATIN); m.boxed([x + 0.08, y + 0.02, top + 0.05], [x + 0.14, y + 0.3, top + 0.13], 0.0, DARK, SATIN); m.boxed([x + 0.7, y + 0.02, top + 0.05], [x + 0.76, y + 0.3, top + 0.13], 0.0, DARK, SATIN); } }
    // the frame: two fins and a lid round the balcony, its deck, teak under both
    let (bx, by) = (-3.2f32, -7.7f32); { let m = &mut h.st.out; let (lo, hi) = (2.98, top + 0.35);
        m.big([bx - 0.125, by, lo], [bx + 0.125, ya, hi], 8, WHITE, RENDER); m.big([xb - 0.25, by, lo], [xb, ya, hi], 8, WHITE, RENDER); m.big([bx + 0.125, by, top + 0.06], [xb - 0.25, ya + 0.1, hi], 8 | 16, WHITE, RENDER); m.pane([[bx + 0.125, ya, top + 0.06], [xb - 0.25, ya, top + 0.06], [xb - 0.25, by, top + 0.06], [bx + 0.125, by, top + 0.06]], TEAK, SLATS);
        let yb_ = ya + 0.1; let hid = m.ink(WHITE, RENDER); for (z, x0) in [(UP - 0.1, bx + 0.125), (top + 0.25, bx + 0.125)] { m.s.face(&[[x0, yb_, z], [xb - 0.25, yb_, z], [xb - 0.25, by + 0.05, z], [x0, by + 0.05, z]], hid); } /* (unseen, within the slabs: what throws their shadow is a face turned from the sun, and the one underneath let it in along the wall) */ m.big([bx + 0.125, by, lo], [xb - 0.25, yb_, UP - 0.02], 8 | 16 | 32, WHITE, RENDER); m.pane([[bx + 0.125, yb_, lo], [xb - 0.25, yb_, lo], [xb - 0.25, by, lo], [bx + 0.125, by, lo]], TEAK, SLATS); m.pane([[bx + 0.125, by, UP - 0.02], [xb - 0.25, by, UP - 0.02], [xb - 0.25, yb_, UP - 0.02], [bx + 0.125, yb_, UP - 0.02]], TEAK, PLANKS); }
    h.glass_rail([bx + 0.125, by + 0.07], [xb - 0.25, by + 0.07], UP - 0.02, 1.1, false); h.floors.push([bx, by, xb, ya + 0.1, UP - 0.02, UP - 0.02]); h.block([bx - 0.125, by, 2.98], [bx + 0.125, ya, top]); h.block([xb - 0.25, by, 2.98], [xb, ya, top]); for x in [-2.0f32, 0.0, 2.0, 4.0, 6.4] { h.dusk([x, -6.6, 2.98], [0.0, 0.0, -1.0], 260.0); } for x in [-0.6f32, 5.0] { h.dusk([x, -6.6, top + 0.06], [0.0, 0.0, -1.0], 200.0); }
    // two round columns of steel carry it
    for x in [bx, xb - 0.125] { h.st.out.lathe([x, by + 0.2, -0.02], [0.0, 0.0, 1.0], &[[0.0, 0.09], [3.0, 0.09]], DARK, SATIN); h.block([x - 0.1, by + 0.1, -0.02], [x + 0.1, by + 0.3, 3.0]); }
    // the terrace: teak boards the length of the house, two steps to the garden
    let (ta, tb) = (-9.6f32, -10.2f32); { let m = &mut h.st.out; for k in 0..3 { let (a, b) = (xa + (xb - xa) / 3.0 * k as f32, xa + (xb - xa) / 3.0 * (k + 1) as f32); m.pane([[a, ta, -0.02], [b, ta, -0.02], [b, ya, -0.02], [a, ya, -0.02]], [164, 116, 76], PLANKS); } m.big([xa, ta, -0.24], [xb, ta + 0.1, -0.02], 8 | 16 | 32, STONE, CONCRETE); m.big([xa, ta + 0.1, -DOWN], [xb, ya, -0.02], 4 | 8 | 16 | 32, STONE, CONCRETE); m.big([xa, tb + 0.3, -0.24], [xb, ta, -0.165], 8 | 16, STONE, CONCRETE); m.big([xa, tb + 0.3, -DOWN], [xb, ta, -0.24], 8 | 16 | 32, STONE, CONCRETE); m.big([xa, tb, -DOWN], [xb, tb + 0.3, -0.31], 8 | 16, STONE, CONCRETE); }
    h.floors.push([xa, ta, xb, ya + 0.01, -0.02, -0.02]); h.floors.push([xa, ta - 0.3, xb, ta, -0.165, -0.165]); h.floors.push([xa, tb, xb, tb + 0.31, -0.31, -0.31]);
    // the porch: a slab of white over it on a blade of rammed laterite, and the door set in teak as high as the house
    { let m = &mut h.st.out; let (px, y0, y1) = (11.0f32, -0.5f32, 3.3f32); m.big([xb, y0, -DOWN], [px, y1, -0.02], 1 | 16 | 32, STONE, CONCRETE); m.pane([[xb, y0, -0.02], [px, y0, -0.02], [px, y1, -0.02], [xb, y1, -0.02]], TILES, BLOCKS); m.big([px, y0, -DOWN], [px + 0.32, y1, -0.235], 1 | 16, STONE, CONCRETE);
        m.big([9.2, y0 - 0.3, -DOWN], [px + 0.1, y0, 2.72], 16 | 32, CLAY, EARTH); m.big([xb, y0 - 0.45, 2.72], [px + 0.5, y1, 3.0], 16, WHITE, RENDER); m.pane([[xb, y1, 2.72], [px + 0.5, y1, 2.72], [px + 0.5, y0 - 0.45, 2.72], [xb, y0 - 0.45, 2.72]], TEAK, SLATS);
        m.boxed([8.5, 0.6, -0.02], [9.1, 2.04, -0.008], 0.003, [70, 62, 52], PILE); }
    h.floors.push([xb - 0.1, -0.5, 11.0, 3.3, -0.02, -0.02]); h.floors.push([11.0, -0.5, 11.32, 3.3, -0.235, -0.235]); h.block([9.2, -0.8, -DOWN], [11.1, -0.5, 2.72]); for (o, d) in [([X1, -5.1f32, 2.3f32], [1.0f32, 0.0f32, 0.0f32]), ([X1, 4.9, 2.3], [1.0, 0.0, 0.0]), ([-9.5, Y0, 2.3], [0.0, -1.0, 0.0]), ([-3.3, Y0, 2.3], [0.0, -1.0, 0.0]), ([X0, -0.6, 2.3], [-1.0, 0.0, 0.0]), ([-5.9, Y1, 2.3], [0.0, 1.0, 0.0]), ([2.0, Y1, 2.3], [0.0, 1.0, 0.0])] { h.dusk(o, d, 260.0); } h.dusk([9.4, 1.4, 2.72], [0.0, 0.0, -1.0], 320.0); h.dusk([10.6, 1.4, 2.72], [0.0, 0.0, -1.0], 320.0);
    { let t = side(TEAK, FLUTED); let s = |y: f32| 3.3 - y; h.st.wall(false, [xb + 0.03, 3.3], [xb + 0.03, 0.2], 0.06, [-0.02, top + 0.6], &[[s(2.52), s(2.08), 0.08, 2.44], [s(1.98), s(0.66), -0.02, 2.46], [s(3.0), s(2.95), 9.0, 9.1]], Some(t), None); let m = &mut h.st.out; for y in [0.2f32, 3.3] { let id = m.ink(TEAK, WOOD); let (a, b) = ([xb, y, -0.02], [xb + 0.06, y, top + 0.6]); let q = [[a[0], y, a[2]], [b[0], y, a[2]], [b[0], y, b[2]], [a[0], y, b[2]]]; if y < 1.0 { m.s.face(&q, id); } else { m.s.face(&[q[1], q[0], q[3], q[2]], id); } } m.pane([[xb, 0.2, top + 0.6], [xb + 0.06, 0.2, top + 0.6], [xb + 0.06, 3.3, top + 0.6], [xb, 3.3, top + 0.6]], TEAK, WOOD); }
}
/// the compound: its wall, its gates, the drive, a roof for the car, paths, beds
fn grounds(h: &mut House) {
    let z = -DOWN; let g = z + 0.02;
    // (no wall and no gate: Kobina, 1 Jan 2027, "remove the walls ... and gate, the house should just face the sea". It stands open, a way of pavers straight down to the beach)
    // (the drive and the way down to the beach are the city's own paving, in public/edits/world.json: tools/home/plot.mjs). Low lamps along the way's first steps
    for y in [-13.0f32, -17.5, -22.0] { for x in [-1.75f32, 0.75] { h.st.out.boxed([x - 0.06, y - 0.06, z - 0.1], [x + 0.06, y + 0.06, z + 0.62], 0.004, DARK, SATIN); h.st.out.boxed([x - 0.09, y - 0.09, z + 0.62], [x + 0.09, y + 0.09, z + 0.66], 0.0, DARK, SATIN); h.block([x - 0.06, y - 0.06, z], [x + 0.06, y + 0.06, z + 0.66]); h.dusk([x, y, z + 0.615], [0.0, 0.0, -1.0], 60.0); } }
    // a roof for the car: posts of dark steel, a slatted top
    { let (x0, x1, y0, y1) = (12.2f32, 18.0f32, 7.2f32, 10.8f32); for (x, y) in [(x0, y0), (x1, y0), (x0, y1), (x1, y1)] { h.st.out.boxed([x - 0.05, y - 0.05, z], [x + 0.05, y + 0.05, 2.3], 0.006, DARK, SATIN); h.block([x - 0.06, y - 0.06, z], [x + 0.06, y + 0.06, 2.3]); } let m = &mut h.st.out; for y in [y0, y1] { m.boxed([x0 - 0.2, y - 0.05, 2.3], [x1 + 0.2, y + 0.05, 2.46], 0.005, DARK, SATIN); } m.big([x0 - 0.2, y0 - 0.2, 2.46], [x1 + 0.2, y1 + 0.2, 2.53], 16, DARK, SEAM); m.pane([[x0 - 0.2, y1 + 0.2, 2.455], [x1 + 0.2, y1 + 0.2, 2.455], [x1 + 0.2, y0 - 0.2, 2.455], [x0 - 0.2, y0 - 0.2, 2.455]], TEAK, SLATS); h.dusk([15.0, 9.0, 2.455], [0.0, 0.0, -1.0], 260.0); }
    // beds: along the drive, by the porch, either side of the terrace
    for b in [[11.4, -3.2, 20.6, -1.5, 0.7], [8.4, 3.7, 11.2, 5.2, 1.0], [-9.6, 6.9, 7.6, 7.8, 0.7], [-12.6, -9.0, -11.7, 5.4, 0.7], [9.2, -9.4, 10.1, -4.4, 0.6]] { let m = &mut h.st.out; m.pane([[b[0], b[1], g + 0.03], [b[2], b[1], g + 0.03], [b[2], b[3], g + 0.03], [b[0], b[3], g + 0.03]], [74, 54, 40], SOIL); for (lo, up) in [([b[0] - 0.08, b[1] - 0.08], [b[2] + 0.08, b[1]]), ([b[0] - 0.08, b[3]], [b[2] + 0.08, b[3] + 0.08]), ([b[0] - 0.08, b[1]], [b[0], b[3]]), ([b[2], b[1]], [b[2] + 0.08, b[3]])] { m.boxed([lo[0], lo[1], z - 0.1], [up[0], up[1], z + 0.12], 0.0, STONE, CONCRETE); } h.st.beds.push([b[0] + 0.1, b[1] + 0.08, b[2] - 0.1, b[3] - 0.08, g + 0.03, b[4]]); }
}
/// each sort of leaf, hung at the origin and shut along +x
pub fn leaves() -> Vec<Part> { (0..4u8).map(|k| { let mut m = Part::new(16); let [w, hh] = LEAF[k as usize]; match k {
    0 => { m.boxed([0.0, -0.02, 0.008], [w, 0.02, hh], 0.003, WHITE, SATIN); for y in [-1.0f32, 1.0] { for (z0, z1) in [(0.16f32, 0.92f32), (1.1, 1.94)] { for (a, b) in [([0.12, z0], [w - 0.12, z0 + 0.018]), ([0.12, z1 - 0.018], [w - 0.12, z1]), ([0.12, z0], [0.138, z1]), ([w - 0.138, z0], [w - 0.12, z1])] { let (p, q) = (y * 0.0195, y * 0.0245); m.boxed([a[0], p.min(q), a[1]], [b[0], p.max(q), b[1]], 0.0, [228, 226, 218], SATIN); } } m.lathe([w - 0.06, y * 0.02, 1.0], [0.0, y, 0.0], &[[0.0, 0.026], [0.006, 0.025], [0.006, 0.01], [0.045, 0.01], [0.045, 0.0]], STEELY, BRUSH); m.boxed([w - 0.185, (y * 0.056f32).min(y * 0.072), 0.99], [w - 0.05, (y * 0.056f32).max(y * 0.072), 1.01], 0.003, STEELY, BRUSH); } }
    1 => { m.boxed([0.0, -0.03, 0.008], [w, 0.03, hh], 0.003, TEAK, WOOD); for k in 0..11 { let x = 0.06 + k as f32 * 0.097; for y in [-1.0f32, 1.0] { m.boxed([x, (y * 0.029f32).min(y * 0.039), 0.05], [x + 0.07, (y * 0.029f32).max(y * 0.039), hh - 0.05], 0.0, [158, 100, 58], WOOD); } } for y in [-0.095f32, 0.095] { m.rod([w - 0.11, y, 0.55], [w - 0.11, y, 1.75], 0.016, BLACK, SATIN); for z in [0.7f32, 1.6] { m.rod([w - 0.11, 0.0, z], [w - 0.11, y, z], 0.009, BLACK, SATIN); } } }
    2 => { let b = 0.05; for (lo, hi) in [([0.0, -0.02, 0.012], [b, 0.02, hh - 0.04]), ([w - b, -0.02, 0.012], [w, 0.02, hh - 0.04]), ([b, -0.02, 0.012], [w - b, 0.02, 0.09]), ([b, -0.02, hh - 0.04 - b], [w - b, 0.02, hh - 0.04])] { m.boxed(lo, hi, 0.003, DARK, ANODISED); } for y in [-1.0f32, 1.0] { m.boxed([w - 0.036, (y * 0.02f32).min(y * 0.045), 0.9], [w - 0.016, (y * 0.02f32).max(y * 0.045), 1.3], 0.003, STEELY, BRUSH); } }
    _ => { m.lathe([0.0; 3], [0.0, 0.0, -1.0], &[[0.0, 0.0], [0.0, 0.06], [0.03, 0.05], [0.035, 0.0125], [0.24, 0.0125], [0.245, 0.06], [0.26, 0.1], [0.32, 0.1], [0.34, 0.07], [0.345, 0.0]], WHITE, SATIN); for k in 0..3 { let (s, c) = (k as f32 * 2.0944).sin_cos(); let id = m.ink(OAK, WOOD); m.s.cuboid_at([c, s, 0.0], [-s * 0.985, c * 0.985, 0.17], [s * 0.17, -c * 0.17, 0.985], [0.0, 0.0, -0.295], [0.08, -0.062, -0.004], [0.66, 0.062, 0.004], 0.0, id); } }
} m }).collect() }
pub fn panes() -> Part { let mut m = Part::new(8); let id = m.ink([255; 3], GLASS); let [w, h] = LEAF[2]; m.s.face(&[[0.05, 0.0, 0.09], [w - 0.05, 0.0, 0.09], [w - 0.05, 0.0, h - 0.09], [0.05, 0.0, h - 0.09]], id); m }
/// the whole from far off
fn far(h: &mut House) { let m = &mut h.st.far; let (xa, xb, ya, yb) = (X0 - 0.125, X1 + 0.125, Y0 - 0.125, Y1 + 0.125); let top = 2.0 * UP; m.big([xa, ya, -DOWN], [xb, yb, top + 0.68], 16 | 32, WHITE, RENDER); m.pane([[xa, ya, top + 0.5], [xb, ya, top + 0.5], [xb, yb, top + 0.5], [xa, yb, top + 0.5]], [176, 172, 164], CONCRETE);
    m.big([-3.325, -7.7, 2.98], [-3.075, ya, top + 0.35], 8, WHITE, RENDER); m.big([xb - 0.25, -7.7, 2.98], [xb, ya, top + 0.35], 8, WHITE, RENDER); m.big([-3.075, -7.7, top + 0.06], [xb - 0.25, ya, top + 0.35], 8, WHITE, RENDER); m.big([-3.075, -7.7, 2.98], [xb - 0.25, ya, UP], 8, WHITE, RENDER); m.big([xa, -9.6, -DOWN], [xb, ya, -0.02], 8 | 16, [164, 116, 76], PLANKS); m.big([xb, -0.95, 2.72], [11.5, 3.3, 3.0], 1, WHITE, RENDER); m.big([xb, 0.2, 0.0], [xb + 0.06, 3.3, top + 0.6], 1 | 16, TEAK, WOOD); m.big([9.2, -0.8, -DOWN], [11.1, -0.5, 2.72], 16 | 32, CLAY, EARTH);
    let k = [34, 38, 42]; let mut dark = |al: u8, at: f32, a: f32, b: f32, z0: f32, z1: f32| { let id = m.ink(k, GLOSS); let q = if al == 0 { [[a, at, z0], [b, at, z0], [b, at, z1], [a, at, z1]] } else { [[at, a, z0], [at, b, z0], [at, b, z1], [at, a, z1]] }; if (al == 0 && at > 0.0) || (al == 1 && at < 0.0) { m.s.face(&[q[1], q[0], q[3], q[2]], id); } else { m.s.face(&q, id); } };
    for (a, b, z, s, e) in [(-8.9f32, -4.1f32, 0.0f32, 0.0f32, 2.56f32), (-2.5, -0.9, 0.0, 0.0, 2.56), (0.4, 6.4, 0.0, 0.0, 2.56), (-2.5, 1.3, UP, 0.0, 2.56), (2.9, 7.1, UP, 0.0, 2.56), (-8.6, -5.0, UP, 0.5, 2.4)] { dark(0, ya - 0.02, a, b, z + s, z + e); } for (a, b, z, s, e) in [(-8.8f32, -6.8f32, 0.0f32, 0.6f32, 2.4f32), (-8.8, -6.8, UP, 0.6, 2.4), (0.6, 3.4, UP, 0.5, 2.6)] { dark(0, yb + 0.02, a, b, z + s, z + e); } for (a, b, z) in [(-4.5f32, -1.5f32, 0.0f32), (-4.5, -1.5, UP)] { dark(1, xb + 0.02, a, b, z + 0.5, z + 2.42); } for (a, b, z) in [(-3.3f32, -1.5f32, 0.4f32), (1.3, 3.5, 0.0), (-4.1, -2.1, UP), (1.3, 3.5, UP)] { dark(1, xa - 0.02, a, b, z + 0.65, z + 2.35); }
    m.big([12.0, 7.0, 2.4], [18.2, 11.0, 2.53], 0, DARK, SATIN); }

pub fn house() -> House {
    let st = Station { out: Part::new(16), rooms: Part::new(16), glass: Part::new(8), far: Part::new(6), leaves: leaves(), fixes: accra_train::station::fixes(), things: vec![], rows: vec![], shows: vec![], marks: vec![], lamps: vec![], doors: vec![], spots: vec![], beds: vec![], stops: vec![] };
    let mut h = House { st, solid: vec![], blocks: vec![], floors: vec![], at: vec![], rooms: vec![], pots: vec![], trees: vec![], mirrors: vec![] }; ground(&mut h); stairs(&mut h); upper(&mut h); outside(&mut h); grounds(&mut h); crate::things::furnish(&mut h); far(&mut h); let g = -DOWN + 0.02; h.floors.push([AREA[0], AREA[1], AREA[2], AREA[3], g, g]); h.st.stops.clear(); for k in h.st.out.ink.iter_mut() { if *k == [214, 224, 222, SATIN] { *k = [168, 184, 188, GLOSS]; } } h
}
