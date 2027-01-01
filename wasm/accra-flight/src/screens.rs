//! What the flight deck's screens show, from the flight itself: each pilot's flight picture and map, the engines, the controls, the small horizon in the middle, the flight computer, the radio. Seven pictures in one
//! (wasm/accra-cockpit SHOWN), written as plates and letters (accra-plates) and drawn by the page in one go (src/render/plates.ts). Laid out after the CRJ's Pro Line screens; nothing is copied off them.
//! Two horizons lean and would spill over: they are written first, and every other screen's own black laid after them.
use crate::{fly::*, hands::{Hands, FT, KT, RANGES}, jet};
use accra_cockpit::{ctl, SHOWN};
use accra_plates::{Pen, Txt, C};
const INK: C = [0.92, 0.95, 0.97, 1.0]; const DIM: C = [0.52, 0.58, 0.63, 1.0]; const BLACK: C = [0.006, 0.008, 0.010, 1.0]; const TAPE: C = [0.090, 0.105, 0.125, 1.0]; const LINE: C = [0.24, 0.28, 0.32, 1.0];
const SKY: C = [0.050, 0.330, 0.720, 1.0]; const EARTH: C = [0.330, 0.200, 0.075, 1.0]; const GREEN: C = [0.16, 0.90, 0.36, 1.0]; const CYAN: C = [0.25, 0.82, 0.98, 1.0]; const PINK: C = [0.95, 0.32, 0.92, 1.0]; const AMBER: C = [1.0, 0.66, 0.08, 1.0]; const RED: C = [0.98, 0.16, 0.10, 1.0]; const YELLOW: C = [0.98, 0.90, 0.20, 1.0];
pub const MOST: usize = 2200; const D: f32 = std::f32::consts::PI / 180.0;

pub struct Screens { p: Pen }
impl std::ops::Deref for Screens { type Target = Pen; fn deref(&self) -> &Pen { &self.p } }
impl std::ops::DerefMut for Screens { fn deref_mut(&mut self) -> &mut Pen { &mut self.p } }
impl Screens {
    /// `wide`: how far each letter moves the pen; they stand in a picture 2048 by 1024, from its top
    pub fn new(wide: &[f32]) -> Screens { Screens { p: Pen::new(wide, 0.0, 128.0, MOST) } }
    fn at(&mut self, k: usize) { self.o = [SHOWN[k][0], SHOWN[k][1]]; }
    fn black(&mut self, k: usize) { self.at(k); let [_, _, w, h] = SHOWN[k]; self.plate(0.0, 0.0, w, h, 0.0, BLACK); }
    fn line(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, w: f32, c: C) { let (dx, dy) = (x1 - x0, y1 - y0); self.put((x0 + x1) * 0.5, (y0 + y1) * 0.5, dx.hypot(dy), w, dy.atan2(dx), 0.0, c); }
    fn arc(&mut self, x: f32, y: f32, r: f32, a: f32, b: f32, w: f32, c: C) { let n = ((b - a).abs() * r / 13.0).ceil().max(1.0) as usize; let s = (b - a) / n as f32; for i in 0..n { let t = a + s * (i as f32 + 0.5); self.put(x + r * t.cos(), y + r * t.sin(), (s.abs() * r) * 1.05, w, t + 1.5708, 0.0, c); } }
    /// again from the flight; true when anything has changed
    pub fn make(&mut self, f: &Fly, h: &Hands) -> bool {
        self.fresh(); let o = &f.o; let (pitch, bank) = (o[out::PITCH], o[out::BANK]);
        self.at(0); self.horizon(208.0, 196.0, 104.0, 112.0, 5.6, pitch, bank); self.at(4); self.horizon(149.0, 176.0, 92.0, 116.0, 5.0, pitch, bank);
        self.flight(f, h); self.small(f); self.black(1); self.map(f, h); self.black(2); self.engines(f, h); self.black(3); self.surfaces(f, h); self.black(5); self.computer(f, h); self.black(6); self.radio();
        let n = self.q.len().min(MOST * 16); self.q.truncate(n); self.changed()
    }
    /// sky and earth leaning in a window (its middle, half its width and height), `k` points a degree, then the black round it
    fn horizon(&mut self, x: f32, y: f32, w: f32, h: f32, k: f32, pitch: f32, bank: f32) {
        let (s, c) = (-bank).sin_cos(); let on = |u: f32, v: f32| (x + u * c - v * s, y + u * s + v * c); let up = (pitch / D * k).clamp(-240.0, 240.0);
        self.plate(x - w, y - h, 2.0 * w, 2.0 * h, 0.0, if up > 0.0 { SKY } else { EARTH }); let (a, b) = on(0.0, up - 200.0); self.put(a, b, 640.0, 400.0, -bank, 0.0, SKY); let (a, b) = on(0.0, up + 200.0); self.put(a, b, 640.0, 400.0, -bank, 0.0, EARTH); let (a, b) = on(0.0, up); self.put(a, b, 640.0, 2.5, -bank, 0.0, INK);
        for i in -8i32..=8 { if i == 0 { continue; } let v = up - i as f32 * 5.0 * k; if v.abs() > h * 0.78 { continue; } let long = if i % 2 == 0 { 42.0 } else { 20.0 }; let (a, b) = on(0.0, v); self.put(a, b, long * 2.0, 2.4, -bank, 0.0, INK); if i % 2 == 0 { for g in [-1.0f32, 1.0] { let (a, b) = on(g * (long + 15.0), v); self.txt(a, b, 17.0, 1, INK, Txt::new().n((i.abs() * 5) as f32, 0)); } } }
    }
    /// the black round a window of a picture
    fn round(&mut self, k: usize, x0: f32, y0: f32, x1: f32, y1: f32) { let [_, _, w, h] = SHOWN[k]; self.at(k); self.plate(-400.0 * (k != 0) as u32 as f32, 0.0, x0 + 400.0 * (k != 0) as u32 as f32, h, 0.0, BLACK); self.plate(x1, 0.0, w - x1, h, 0.0, BLACK); self.plate(0.0, 0.0, w, y0, 0.0, BLACK); self.plate(0.0, y1, w, h - y1, 0.0, BLACK); }
    /// a tape of figures: its box, what it stands at, points a unit, a mark every `step`, a figure every `name` marks
    #[allow(clippy::too_many_arguments)]
    fn tape(&mut self, x: f32, y: f32, w: f32, h: f32, v: f32, k: f32, step: f32, name: i32, right: bool, div: f32) {
        self.plate(x, y - h, w, h * 2.0, 0.0, TAPE); let first = ((v - h / k) / step).floor() as i32; let n = (2.0 * h / k / step) as i32 + 2;
        for i in first..=first + n { let q = i as f32 * step; let t = y - (q - v) * k; if (t - y).abs() > h - 7.0 || q < 0.0 { continue; } let (a, l) = if right { (x, 11.0) } else { (x + w - 11.0, 11.0) }; self.plate(a, t - 1.2, l, 2.4, 0.0, INK); if i % name == 0 && (t - y).abs() > 20.0 { self.txt(if right { x + 17.0 } else { x + w - 17.0 }, t, 21.0, if right { 0 } else { 2 }, INK, Txt::new().n(q / div, 0)); } }
    }
    fn flight(&mut self, f: &Fly, h: &Hands) {
        let o = &f.o; let (kt, ft) = (o[out::SPEED] * KT, o[out::HEIGHT] * FT); let (x, y, w, t) = (208.0, 196.0, 104.0, 112.0); self.round(0, x - w, y - t, x + w, y + t); let bank = o[out::BANK];
        // what holds it: speed, way, height
        let on = |k: usize| h.c[k] > 0.5; let ap = on(ctl::PILOT); let word = |a: &'static [u8], b: bool| -> &'static [u8] { if b { a } else { b"" } };
        self.say(54.0, 26.0, 22.0, 1, GREEN, word(b"SPD", on(ctl::SPEED))); self.say(150.0, 26.0, 22.0, 1, GREEN, if on(ctl::APPROACH) { b"APPR" } else { word(b"HDG", on(ctl::HEADING) && ap) }); self.say(280.0, 26.0, 22.0, 1, GREEN, if on(ctl::CLIMB) && ap { b"VS" } else { word(b"ALT", on(ctl::HEIGHT) && ap) }); self.say(208.0, 54.0, 22.0, 1, if ap { GREEN } else { DIM }, if ap { b"AP" } else { b"BY HAND" });
        // the jet itself, the bank's scale
        for g in [-1.0f32, 1.0] { self.plate(x + g * 62.0 - 26.0, y - 3.5, 52.0, 7.0, 1.0, YELLOW); self.plate(x + g * 37.0 - 2.5, y - 3.0, 5.0, 15.0, 1.0, YELLOW); } self.plate(x - 4.0, y - 4.0, 8.0, 8.0, 1.0, YELLOW);
        for a in [-45.0f32, -30.0, -20.0, -10.0, 0.0, 10.0, 20.0, 30.0, 45.0] { let (s, c) = (a * D).sin_cos(); let l = if a % 30.0 == 0.0 { 15.0 } else { 9.0 }; self.line(x + s * 94.0, y - c * 94.0, x + s * (94.0 + l), y - c * (94.0 + l), 2.4, INK); } { let (s, c) = (-bank).clamp(-1.1, 1.1).sin_cos(); self.put(x + s * 86.0, y - c * 86.0, 11.0, 11.0, -bank + 0.785, 0.0, INK); self.put(x + s * 80.0, y - c * 80.0, 18.0, 5.0, -bank, 0.0, INK); }
        // the way it goes, as against the way it points
        { let p = o[out::PITCH] - o[out::PATH]; let (u, v) = (o[out::SLIP].clamp(-0.2, 0.2) / D * 5.6, (p / D * 5.6).clamp(-90.0, 90.0)); self.arc(x + u, y + v, 7.0, 0.0, 6.2832, 2.4, GREEN); self.plate(x + u - 17.0, y + v - 1.2, 10.0, 2.4, 0.0, GREEN); self.plate(x + u + 7.0, y + v - 1.2, 10.0, 2.4, 0.0, GREEN); self.plate(x + u - 1.2, y + v - 15.0, 2.4, 8.0, 0.0, GREEN); }
        // the runway's slope and line, once it is ahead
        let [along, across, glide] = f.line(); let near = along < 300.0 && along > -18_000.0 && (o[out::TRACK] - f.runway.way).cos() > 0.3;
        if near { let far = (300.0 - along).max(200.0); let up = (glide / far / 0.0524 / 0.45).clamp(-1.0, 1.0); let side = (across / far.max(900.0) / 0.045).clamp(-1.0, 1.0); for i in [-2.0f32, -1.0, 1.0, 2.0] { self.arc(x + 92.0, y + i * 36.0, 3.5, 0.0, 6.2832, 1.8, INK); self.arc(x + i * 36.0, y + 100.0, 3.5, 0.0, 6.2832, 1.8, INK); } self.put(x + 92.0, y + up * 72.0, 11.0, 11.0, 0.785, 0.0, PINK); self.put(x - side * 72.0, y + 100.0, 11.0, 11.0, 0.785, 0.0, PINK); }
        // speed: its tape, the most for the flaps in red, the least it flies at, the one set
        self.tape(8.0, y, 78.0, t, kt, 2.3, 10.0, 2, false, 1.0); let at = |v: f32, now: f32, k: f32| (y - (v - now) * k).clamp(y - t, y + t); let most = at(o[out::FLAPS_MOST] * KT, kt, 2.3); self.plate(86.0, y - t, 7.0, most - y + t, 0.0, RED);
        if o[out::WHEELS] == 0.0 { let lift = 2.0 * jet::MASS * G / (AIR * jet::WING * (4.9 * (jet::SURFACES[0].stall + jet::SLATS * o[out::FLAPS].min(1.0)) + flap(o[out::FLAPS])[0])); let least = at(lift.max(0.0).sqrt() * KT * 1.06, kt, 2.3); self.plate(86.0, least, 7.0, y + t - least, 0.0, AMBER); }
        if on(ctl::SPEED) { let v = at(h.c[ctl::SET_SPEED], kt, 2.3); self.plate(78.0, v - 8.0, 14.0, 16.0, 0.0, CYAN); } self.plate(4.0, y - 19.0, 74.0, 38.0, 3.0, INK); self.plate(6.0, y - 17.0, 70.0, 34.0, 2.0, BLACK); let c = if kt > o[out::FLAPS_MOST] * KT { RED } else { INK }; self.txt(70.0, y, 31.0, 2, c, Txt::new().n(kt, 0));
        // height, and the one set over it
        self.tape(326.0, y, 84.0, t, ft, 0.36, 100.0, 2, true, 1.0); let v = at(h.c[ctl::SET_HEIGHT], ft, 0.36); self.plate(320.0, v - 8.0, 10.0, 16.0, 0.0, CYAN); self.plate(330.0, y - 19.0, 84.0, 38.0, 3.0, INK); self.plate(332.0, y - 17.0, 80.0, 34.0, 2.0, BLACK); self.txt(408.0, y, 28.0, 2, INK, Txt::new().n((ft / 10.0).round() * 10.0, 0)); self.txt(406.0, 68.0, 22.0, 2, CYAN, Txt::new().n(h.c[ctl::SET_HEIGHT], 0));
        let clear = o[out::GROUND] * FT; if clear < 2500.0 { self.txt(x, y + 82.0, 27.0, 1, if clear < 200.0 { AMBER } else { GREEN }, Txt::new().n(if clear > 100.0 { (clear / 10.0).round() * 10.0 } else { clear.max(0.0) }, 0)); }
        self.say(44.0, 326.0, 20.0, 1, DIM, b"KT"); self.say(368.0, 326.0, 20.0, 1, DIM, b"FT");
        // the compass: a rose turned by the way it points, the runway's line through it, the climb beside it
        let (cx, cy, r) = (186.0, 434.0, 82.0); let hd = o[out::HEADING]; self.rose(cx, cy, r, hd, 0.0, 6.2832); if near { let a = f.runway.way - hd; let (s, c) = a.sin_cos(); let off = (across / 300.0).clamp(-1.0, 1.0) * -34.0; self.line(cx + s * 72.0, cy - c * 72.0, cx + s * 42.0, cy - c * 42.0, 4.0, PINK); self.line(cx - s * 72.0, cy + c * 72.0, cx - s * 42.0, cy + c * 42.0, 4.0, PINK); self.line(cx + c * off + s * 36.0, cy + s * off - c * 36.0, cx + c * off - s * 36.0, cy + s * off + c * 36.0, 4.0, PINK); }
        { let a = h.c[ctl::SET_HEADING] * D - hd; let (s, c) = a.sin_cos(); self.put(cx + s * (r + 5.0), cy - c * (r + 5.0), 18.0, 7.0, a, 1.0, CYAN); } self.plate(cx - 2.5, cy - 15.0, 5.0, 34.0, 0.0, INK); self.plate(cx - 15.0, cy - 3.0, 30.0, 5.0, 0.0, INK); self.plate(cx - 7.0, cy + 13.0, 14.0, 4.0, 0.0, INK);
        self.plate(cx - 27.0, 330.0, 54.0, 24.0, 2.0, TAPE); self.txt(cx, 342.0, 23.0, 1, INK, Txt::new().n(hd.to_degrees().rem_euclid(360.0).round() % 360.0, 0));
        let (vx, vy) = (352.0, 434.0); for i in -3i32..=3 { let a = 3.1416 + i as f32 * 0.42; let (s, c) = a.sin_cos(); self.line(vx + c * 52.0, vy + s * 52.0, vx + c * 44.0, vy + s * 44.0, 2.4, INK); if i % 3 != 0 || i == 0 { continue; } self.txt(vx + c * 31.0, vy + s * 31.0, 18.0, 1, DIM, Txt::new().n(3.0, 0)); } let fpm = o[out::CLIMB] * FT * 60.0; let a = 3.1416 + (fpm / 1000.0).clamp(-3.4, 3.4) * 0.42; self.line(vx, vy, vx + a.cos() * 48.0, vy + a.sin() * 48.0, 4.0, GREEN); self.txt(vx + 20.0, 500.0, 24.0, 1, GREEN, Txt::new().n((fpm / 100.0).round() * 100.0, 0));
        self.say(10.0, 372.0, 19.0, 0, DIM, b"GS"); let gs = f.v.0.hypot(f.v.1) * KT; self.txt(40.0, 372.0, 22.0, 0, INK, Txt::new().n(gs, 0)); if near { self.say(10.0, 500.0, 19.0, 0, DIM, b"RWY"); self.txt(10.0, 474.0, 22.0, 0, PINK, Txt::new().n((-along).max(0.0) / 1852.0, 1)); }
    }
    /// a compass card: a mark each ten degrees, a figure each thirty, only from `a` to `b` off the top
    fn rose(&mut self, x: f32, y: f32, r: f32, hd: f32, a: f32, b: f32) {
        for i in 0..36 { let t = (i as f32 * 10.0 * D - hd).rem_euclid(6.2832); if b < 6.0 && t > b && t < 6.2832 + a { continue; } let (s, c) = t.sin_cos(); let l = if i % 3 == 0 { 11.0 } else { 6.0 }; self.line(x + s * r, y - c * r, x + s * (r - l), y - c * (r - l), 2.2, INK); if i % 3 == 0 { let q = r - 22.0; let w: &[u8] = match i { 0 => b"N", 9 => b"E", 18 => b"S", 27 => b"W", _ => b"" }; if w.is_empty() { self.txt(x + s * q, y - c * q, 18.0, 1, INK, Txt::new().n(i as f32, 0)); } else { self.say(x + s * q, y - c * q, 20.0, 1, INK, w); } } }
    }
    fn small(&mut self, f: &Fly) {
        let o = &f.o; let (x, y, w, t) = (149.0, 176.0, 92.0, 116.0); self.round(4, x - w, y - t, x + w, y + t); self.round_right(x + w); for g in [-1.0f32, 1.0] { self.plate(x + g * 42.0 - 18.0, y - 3.0, 36.0, 6.0, 1.0, YELLOW); } self.plate(x - 4.0, y - 4.0, 8.0, 8.0, 1.0, YELLOW);
        self.plate(2.0, y - 18.0, 64.0, 36.0, 3.0, TAPE); self.txt(62.0, y, 29.0, 2, INK, Txt::new().n(o[out::SPEED] * KT, 0)); self.plate(214.0, y - 18.0, 84.0, 36.0, 3.0, TAPE); self.txt(294.0, y, 27.0, 2, INK, Txt::new().n((o[out::HEIGHT] * FT / 10.0).round() * 10.0, 0)); self.say(10.0, 30.0, 24.0, 0, DIM, b"STBY"); self.txt(289.0, 30.0, 24.0, 2, GREEN, Txt::new().s(b"1013")); self.txt(x, 326.0, 28.0, 1, INK, Txt::new().n(o[out::HEADING].to_degrees().rem_euclid(360.0).round() % 360.0, 0));
    }
    fn round_right(&mut self, _x: f32) {}
    fn map(&mut self, f: &Fly, h: &Hands) {
        let o = &f.o; let hd = o[out::HEADING]; let (x, y, r) = (208.0, 428.0, 318.0); let range = RANGES[h.c[ctl::RANGE] as usize % 5] * 1852.0; let k = r / range; let [along, across, _] = f.line(); let w = f.runway.way;
        // the outer arc with its figures; half way a broken one
        self.arc(x, y, r, -1.5708 - 0.66, -1.5708 + 0.66, 2.0, DIM); for i in 0..36 { let t = { let t = (i as f32 * 10.0 * D - hd).rem_euclid(6.2832); if t > 3.1416 { t - 6.2832 } else { t } }; if t.abs() > 0.64 { continue; } let (s, c) = t.sin_cos(); let l = if i % 3 == 0 { 14.0 } else { 8.0 }; self.line(x + s * r, y - c * r, x + s * (r + l), y - c * (r + l), 2.2, INK); if i % 3 == 0 { self.txt(x + s * (r + 28.0), y - c * (r + 28.0), 22.0, 1, INK, Txt::new().n(if i == 0 { 36.0 } else { i as f32 }, 0)); } }
        for i in -7..7 { let a = -1.5708 + (i as f32 + 0.5) * 0.2; self.arc(x, y, r * 0.5, a - 0.05, a + 0.05, 1.8, LINE); } self.txt(x + r * 0.5 * 0.80 + 8.0, y - r * 0.5 * 0.60, 19.0, 0, CYAN, Txt::new().n(range / 1852.0 * 0.5, if range < 10_000.0 { 1 } else { 0 }));
        // the runway and the line to it, as they lie: from along and across it to ahead and to the right
        let (s, c) = (w - hd).sin_cos(); let spot = |a: f32, b: f32| { let (a, b) = (a - along, b - across); let (ahead, right) = (a * c - b * s, a * s + b * c); (x + right * k, y - ahead * k) }; let inside = |p: (f32, f32)| p.0 > 8.0 && p.0 < 408.0 && p.1 < 500.0 && p.1 > 96.0 && (p.0 - x).hypot(p.1 - y) < r;
        for i in 1..36 { let a = -(i as f32) * 500.0; let (p, q) = (spot(a, 0.0), spot(a + 260.0, 0.0)); if inside(p) && inside(q) { self.line(p.0, p.1, q.0, q.1, 2.4, PINK); } } for i in 0..8 { let (a, b) = (spot(f.runway.long * i as f32 / 8.0, 0.0), spot(f.runway.long * (i + 1) as f32 / 8.0, 0.0)); if inside(a) && inside(b) { self.line(a.0, a.1, b.0, b.1, (61.0 * k).max(5.0), INK); } }
        for (i, d) in [5.0f32, 10.0].into_iter().enumerate() { let p = spot(-d * 1852.0, 0.0); if inside(p) { self.put(p.0, p.1, 13.0, 13.0, 0.785, 0.0, PINK); self.say(p.0 + 14.0, p.1, 18.0, 0, PINK, [b"FIVE", b"TEN "][i]); } }
        // where it goes, the way set, the jet
        { let t = o[out::TRACK] - hd; if o[out::SPEED] > 15.0 { let (s, c) = t.sin_cos(); for i in 0..9 { let (a, b) = (0.1 + i as f32 * 0.1, 0.1 + i as f32 * 0.1 + 0.05); if b < 0.98 && s.abs() * a * r < 196.0 { self.line(x + s * a * r, y - c * a * r, x + s * b * r, y - c * b * r, 2.0, GREEN); } } } let a = { let a = (h.c[ctl::SET_HEADING] * D - hd).rem_euclid(6.2832); if a > 3.1416 { a - 6.2832 } else { a } }; if a.abs() < 0.64 { let (s, c) = a.sin_cos(); self.put(x + s * (r + 6.0), y - c * (r + 6.0), 24.0, 9.0, a, 1.0, CYAN); } }
        self.plate(x - 3.0, y - 20.0, 6.0, 46.0, 2.0, INK); self.plate(x - 21.0, y - 3.0, 42.0, 7.0, 1.0, INK); self.plate(x - 9.0, y + 19.0, 18.0, 5.0, 1.0, INK);
        self.plate(0.0, 0.0, 416.0, 62.0, 0.0, BLACK); self.txt(x, 30.0, 27.0, 1, INK, Txt::new().s(b"HDG ").n(hd.to_degrees().rem_euclid(360.0).round() % 360.0, 0)); self.say(10.0, 22.0, 20.0, 0, PINK, b"CHALE"); let name = ((w.to_degrees().rem_euclid(360.0) / 10.0).round() as i32 + 35) % 36 + 1; self.txt(10.0, 46.0, 20.0, 0, PINK, Txt::new().s(b"RWY ").two(name as u32)); let far = along.min(0.0).hypot(across); self.txt(406.0, 22.0, 22.0, 2, INK, Txt::new().n(far / 1852.0, 1).s(b" NM")); let gs = f.v.0.hypot(f.v.1); if gs > 20.0 { let t = far / gs; self.txt(406.0, 46.0, 20.0, 2, DIM, Txt::new().two((t / 60.0) as u32).s(b":").two(t as u32 % 60)); }
        self.plate(0.0, 492.0, 416.0, 36.0, 0.0, BLACK); let wind = f.wind.0.hypot(f.wind.1); self.txt(10.0, 510.0, 20.0, 0, INK, Txt::new().s(b"WIND ").n(f.wind.0.atan2(f.wind.1).to_degrees().rem_euclid(360.0) + 180.0 - if f.wind.0.atan2(f.wind.1).to_degrees().rem_euclid(360.0) >= 180.0 { 360.0 } else { 0.0 }, 0).s(b" / ").n(wind * KT, 0)); self.txt(406.0, 510.0, 20.0, 2, INK, Txt::new().s(b"GS ").n(gs * KT, 0));
    }
    /// a round gauge open at its foot: how full (0 to 1), where its red begins
    #[allow(clippy::too_many_arguments)]
    fn gauge(&mut self, x: f32, y: f32, r: f32, v: f32, red: f32, t: Txt) { let (a, l) = (2.35f32, 4.1f32); let v = v.clamp(0.0, 1.05); self.arc(x, y, r, a, a + l * red, 3.0, GREEN); self.arc(x, y, r, a + l * red, a + l, 3.0, RED); let (s, c) = (a + l * v).sin_cos(); let k = if v > red { RED } else { GREEN }; self.line(x, y, x + c * (r - 3.0), y + s * (r - 3.0), 4.0, k); self.plate(x - 4.0, y - r * 0.62, r + 8.0, 25.0, 1.0, BLACK); self.txt(x + r + 2.0, y - r * 0.62 + 12.0, 23.0, 2, k, t); }
    fn engines(&mut self, f: &Fly, h: &Hands) {
        let o = &f.o; let rows: [(&[u8], f32, f32, f32, f32); 4] = [(b"N1", 24.0, 74.0, 105.0, 0.94), (b"ITT", 480.0, 410.0, 1000.0, 0.90), (b"N2", 60.0, 38.0, 105.0, 0.95), (b"OIL", 38.0, 44.0, 100.0, 0.95)];
        for (i, (t, a, b, top, red)) in rows.into_iter().enumerate() { let y = 52.0 + i as f32 * 104.0; for e in 0..2 { let n = ((o[out::ENGINE + e] - 0.22) / 0.78).clamp(0.0, 1.0); let v = a + b * n * if i == 0 { 0.96 } else { 1.0 }; self.gauge([56.0, 160.0][e], y, 38.0, v / top, red, Txt::new().n(v, if i == 1 || i == 3 { 0 } else { 1 })); } self.say(108.0, y + 30.0, 20.0, 1, CYAN, t); }
        for e in 0..2 { let n = ((o[out::ENGINE + e] - 0.22) / 0.78).clamp(0.0, 1.0); self.txt([56.0, 160.0][e], 470.0, 23.0, 1, GREEN, Txt::new().n(180.0 + 1420.0 * n, 0)); } self.say(108.0, 496.0, 19.0, 1, CYAN, b"FUEL FLOW KG/H"); if o[out::REVERSE] > 0.5 { self.plate(60.0, 2.0, 96.0, 24.0, 2.0, GREEN); self.say(108.0, 14.0, 20.0, 1, BLACK, b"REV"); }
        // what it says: the worst first
        let mut y = 24.0; let mut word = |s: &mut Screens, c: C, t: &[u8]| { if y < 300.0 { s.say(232.0, y, 21.0, 0, c, t); y += 27.0; } };
        if f.wrecked { word(self, RED, b"WRECKED"); } if o[out::STALLED] > 0.5 { word(self, RED, b"STALL"); } if h.c[ctl::HORN] > 0.5 { word(self, RED, b"GEAR NOT DOWN"); } if o[out::SPEED] > o[out::FLAPS_MOST] + 1.0 { word(self, RED, b"OVERSPEED"); } if h.c[ctl::CAUTION] > 0.5 { word(self, AMBER, b"AP OFF"); } if h.c[ctl::PARK] > 0.5 { word(self, if o[out::THRUST] > 0.1 { AMBER } else { GREEN }, b"PARKING BRAKE"); } if h.fuel < 500.0 { word(self, AMBER, b"FUEL LOW"); }
        if o[out::SPOILERS] > 0.05 { word(self, GREEN, b"SPOILERS"); } if o[out::WHEELS] > 0.0 && o[out::FLAPS] > 5.0 && o[out::SPEED] < 5.0 { word(self, GREEN, b"T/O CONFIG OK"); } if h.c[ctl::BELTS] > 0.5 { word(self, GREEN, b"SEAT BELTS"); } if h.c[ctl::SMOKING] > 0.5 { word(self, GREEN, b"NO SMOKING"); } if h.c[ctl::LAND_L] + h.c[ctl::LAND_N] + h.c[ctl::LAND_R] > 0.5 { word(self, GREEN, b"LANDING LIGHTS"); }
        // the wheels, the flaps, the fuel
        let g = o[out::GEAR]; self.say(316.0, 322.0, 19.0, 1, CYAN, b"GEAR"); for i in 0..3 { let x = 256.0 + 60.0 * i as f32; let c = if g > 0.99 { GREEN } else if g < 0.01 { LINE } else { AMBER }; self.plate(x - 25.0, 336.0, 50.0, 30.0, 2.0, c); self.plate(x - 23.0, 338.0, 46.0, 26.0, 1.0, BLACK); self.say(x, 351.0, 20.0, 1, if g < 0.01 { DIM } else { c }, if g > 0.99 { b"DN" } else if g < 0.01 { b"UP" } else { b"--" }); }
        let d = o[out::FLAPS]; self.say(232.0, 396.0, 19.0, 0, CYAN, b"FLAPS"); self.txt(400.0, 396.0, 25.0, 2, GREEN, Txt::new().n(d, 0)); self.plate(232.0, 412.0, 168.0, 6.0, 0.0, LINE); self.plate(232.0, 412.0, 168.0 * d / 45.0, 6.0, 0.0, GREEN); for q in jet::FLAPS { self.plate(231.0 + 168.0 * q[0] / 45.0, 406.0, 2.0, 18.0, 0.0, INK); }
        self.say(232.0, 452.0, 19.0, 0, CYAN, b"FUEL KG"); for (i, v) in [0.5f32, 0.5].into_iter().enumerate() { self.txt(270.0 + 90.0 * i as f32, 480.0, 23.0, 1, GREEN, Txt::new().n(h.fuel * v, 0)); } self.say(232.0, 508.0, 19.0, 0, DIM, b"TOTAL"); self.txt(400.0, 508.0, 23.0, 2, GREEN, Txt::new().n(h.fuel, 0));
    }
    fn surfaces(&mut self, f: &Fly, h: &Hands) {
        let o = &f.o; self.say(208.0, 22.0, 23.0, 1, INK, b"FLIGHT CONTROLS");
        // from behind: each surface as it stands
        let up = |s: &mut Screens, x: f32, y: f32, v: f32| { s.plate(x - 7.0, y - 38.0, 14.0, 76.0, 1.0, TAPE); s.plate(x - 12.0, y - 1.0, 24.0, 2.0, 0.0, DIM); let d = v.clamp(-1.0, 1.0) * 34.0; s.plate(x - 7.0, y - d.max(0.0), 14.0, d.abs(), 0.0, GREEN); s.plate(x - 11.0, y - d - 2.5, 22.0, 5.0, 0.0, INK); };
        let (a, e) = (o[out::AILERON], o[out::ELEVATOR]); up(self, 42.0, 96.0, -a); up(self, 374.0, 96.0, a); up(self, 158.0, 96.0, e); up(self, 258.0, 96.0, e); for (x, t) in [(42.0f32, &b"AIL"[..]), (374.0, b"AIL"), (208.0, b"ELEV")] { self.say(x, if x == 208.0 { 96.0 } else { 148.0 }, 19.0, 1, CYAN, t); }
        for (i, x) in [86.0f32, 112.0, 304.0, 330.0].into_iter().enumerate() { let v = o[out::SPOILERS]; self.plate(x - 9.0, 128.0 - 52.0 * v, 18.0, 6.0 + 52.0 * v, 1.0, if v > 0.05 { GREEN } else { LINE }); let _ = i; } self.say(99.0, 148.0, 19.0, 1, CYAN, b"SPLR"); self.say(317.0, 148.0, 19.0, 1, CYAN, b"SPLR");
        self.plate(128.0, 188.0, 160.0, 14.0, 1.0, TAPE); self.plate(207.0, 183.0, 2.0, 24.0, 0.0, DIM); let d = o[out::RUDDER].clamp(-1.0, 1.0) * 76.0; self.plate(205.5 + d, 184.0, 5.0, 22.0, 0.0, INK); self.say(208.0, 222.0, 19.0, 1, CYAN, b"RUDDER");
        self.plate(24.0, 244.0, 368.0, 2.0, 0.0, LINE); self.say(28.0, 270.0, 20.0, 0, CYAN, b"STAB TRIM"); self.plate(150.0, 264.0, 170.0, 12.0, 1.0, TAPE); self.plate(150.0 + 56.0, 264.0, 62.0, 12.0, 0.0, [0.05, 0.30, 0.13, 1.0]); let t = ((-o[out::TRIM] + 0.6) / 1.6).clamp(0.0, 1.0); self.plate(148.0 + 170.0 * t, 258.0, 5.0, 24.0, 0.0, INK); self.txt(392.0, 270.0, 23.0, 2, GREEN, Txt::new().n(t * 14.0, 1));
        let cabin = (o[out::HEIGHT] * FT * 0.22).max(0.0); let rows: [(&[u8], Txt, C); 6] = [(b"CABIN ALT", Txt::new().n((cabin / 10.0).round() * 10.0, 0).s(b" FT"), GREEN), (b"DIFF", Txt::new().n((o[out::HEIGHT] * FT * 0.00036).clamp(0.0, 8.4), 1).s(b" PSI"), GREEN), (b"CABIN", Txt::new().s(b"23 C"), GREEN), (b"HYDRAULICS", Txt::new().s(b"3000 PSI"), GREEN), (b"BRAKES", Txt::new().n(f.c[inp::BRAKE] * 100.0, 0).s(b" %"), if f.c[inp::BRAKE] > 0.05 { AMBER } else { GREEN }), (b"TILT LOAD", Txt::new().n(o[out::LOAD], 2).s(b" G"), if o[out::LOAD] > 2.2 { AMBER } else { GREEN })];
        for (i, (t, v, c)) in rows.into_iter().enumerate() { let y = 312.0 + i as f32 * 31.0; let t: &[u8] = if i == 5 { b"LOAD" } else { t }; self.say(28.0, y, 20.0, 0, CYAN, t); self.txt(392.0, y, 23.0, 2, c, v); } let _ = h; self.say(208.0, 508.0, 20.0, 1, DIM, b"DOORS SHUT");
    }
    fn computer(&mut self, f: &Fly, h: &Hands) {
        let o = &f.o; let [along, across, glide] = f.line(); let way = f.runway.way; let name = ((way.to_degrees().rem_euclid(360.0) / 10.0).round() as u32 + 35) % 36 + 1; self.say(14.0, 24.0, 27.0, 0, CYAN, b"ACT LEGS"); self.say(396.0, 24.0, 25.0, 2, CYAN, b"1/1"); self.plate(0.0, 44.0, 410.0, 2.0, 0.0, LINE); let far = along.min(0.0).hypot(across) / 1852.0;
        let rows: [(&[u8], Txt, Txt, C); 5] = [(b"CHALE CITY", Txt::new().s(b"RWY ").two(name), Txt::new().n(far, 1).s(b" NM"), PINK), (b"LINE", Txt::new().n(way.to_degrees().rem_euclid(360.0).round(), 0).s(b" DEG"), Txt::new().n(across.abs(), 0).s(if across > 0.0 { b" M RIGHT" } else { b" M LEFT" }), INK), (b"SLOPE", Txt::new().s(b"3.0 DEG"), if along < -500.0 { Txt::new().n(glide.abs() * FT, 0).s(if glide > 0.0 { b" FT HIGH" } else { b" FT LOW" }) } else { Txt::new().s(b"---") }, INK), (b"CRUISE", Txt::new().n(h.c[ctl::SET_SPEED], 0).s(b" KT"), Txt::new().n(h.c[ctl::SET_HEIGHT], 0).s(b" FT"), GREEN), (b"NOW", Txt::new().n(o[out::SPEED] * KT, 0).s(b" KT"), Txt::new().n((o[out::HEIGHT] * FT / 10.0).round() * 10.0, 0).s(b" FT"), GREEN)];
        for (i, (t, a, b, c)) in rows.into_iter().enumerate() { let y = 66.0 + i as f32 * 57.0; self.say(14.0, y, 19.0, 0, DIM, t); self.txt(14.0, y + 25.0, 27.0, 0, c, a); self.txt(396.0, y + 25.0, 27.0, 2, c, b); }
    }
    fn radio(&mut self) { for (i, (t, a, b)) in [(&b"COM"[..], &b"124.50"[..], &b"121.90"[..]), (b"NAV", b"110.30", b"113.10"), (b"ATC", b"2604", b"STBY")].into_iter().enumerate() { let y = 40.0 + i as f32 * 76.0; self.say(14.0, y, 24.0, 0, CYAN, t); self.say(214.0, y, 38.0, 2, GREEN, a); self.plate(246.0, y - 24.0, 156.0, 48.0, 3.0, LINE); self.plate(248.0, y - 22.0, 152.0, 44.0, 2.0, BLACK); self.say(324.0, y, 32.0, 1, INK, b); } }
}
#[cfg(test)]
mod tests {
    use super::*;
    /// on the ground, in a turn, on the slope, upside down: every figure is one, and the list fits its room
    #[test]
    fn written() {
        let mut f = Fly::new(); f.runway = Runway { at: [0.0, 0.0], way: 0.0, long: 3403.0, level: 0.0 }; let mut h = Hands::default(); let mut s = Screens::new(&[0.55; 95]); let cap = s.q.capacity(); let mut most = 0;
        for k in 0..4 { match k { 0 => f.stand(0.0, 10.0, 0.0), 1 => { f.aloft(0.0, -5000.0, 800.0, 1.0, 110.0, 0.1, false); f.c[inp::BANK] = 1.0; } 2 => f.aloft(20.0, -4000.0, 226.0, 0.0, 72.0, -0.05, true), _ => { f.help = 0; f.aloft(0.0, 0.0, 900.0, 0.0, 110.0, 0.0, false); f.c[inp::BANK] = 1.0; } } for i in 0..900 { f.step(); if i % 4 == 0 { h.step(&mut f, [0.0; 6], true, 0.033); s.make(&f, &h); most = most.max(s.q.len() / 16); assert!(s.q.iter().all(|v| v.is_finite())); } } }
        println!("{most} plates and letters at most"); assert!(most < MOST && s.q.capacity() <= cap.max(s.last.capacity()));
    }
}
