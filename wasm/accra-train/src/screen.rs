//! What the desk's four screens show: a list of plates and letters made from the driving's block, a few times a second, drawn by the page into one
//! picture (src/rail/pesaDesk.ts). Sixteen numbers each: middle, size, (cos, sin) of its turn, corner's round, unused, the letter's cell (none: plain), colour.
//! The layouts are ours: no picture of a Link's screens in service was found but the round speed dial of SA139-002.
use crate::drive::{ctl, lamp, out, TOP};
type C = [f32; 4];
const INK: C = [0.90, 0.94, 0.97, 1.0]; const DIM: C = [0.50, 0.57, 0.63, 1.0]; const LINE: C = [0.20, 0.25, 0.29, 1.0]; const BACK: C = [0.018, 0.026, 0.034, 1.0]; const PLATE: C = [0.045, 0.062, 0.078, 1.0];
const RED: C = [0.95, 0.20, 0.14, 1.0]; const AMBER: C = [0.98, 0.66, 0.10, 1.0]; const GREEN: C = [0.20, 0.80, 0.42, 1.0]; const BLUE: C = [0.25, 0.62, 0.98, 1.0];
/// each screen's place in the picture (left, top, width, height), of 1920 by 640
pub const AT: [[f32; 4]; 4] = [[0.0, 484.0, 480.0, 156.0], [0.0, 0.0, 640.0, 480.0], [640.0, 0.0, 640.0, 480.0], [1280.0, 0.0, 640.0, 480.0]];
pub const LOCKS: [&str; 11] = ["", "SWITCH THE DESK ON", "START THE ENGINES", "VIGILANCE BRAKE: STAND, FULL BRAKE, ACKNOWLEDGE", "EMERGENCY BRAKE", "DOORS NOT SHUT", "PARKING BRAKE IS ON", "SET THE DIRECTION", "BRAKE PIPE FILLING", "AIR PRESSURE LOW", "OFF THE RAILS"];

/// letters without the allocator
struct Txt { b: [u8; 64], n: usize }
impl Txt {
    fn new() -> Txt { Txt { b: [0; 64], n: 0 } }
    fn s(mut self, t: &[u8]) -> Txt { for &c in t { if self.n < 64 { self.b[self.n] = c; self.n += 1; } } self }
    fn n(mut self, v: f32, dec: u32) -> Txt { let k = 10u32.pow(dec); let q = (v.abs() * k as f32 + 0.5) as u32; if v < 0.0 && q > 0 { self = self.s(b"-"); } let mut d = [0u8; 10]; let mut i = 0; let mut x = q; while i <= dec as usize || x > 0 { d[i] = b'0' + (x % 10) as u8; x /= 10; i += 1; } for j in (0..i).rev() { if dec > 0 && j + 1 == dec as usize { self = self.s(b"."); } self = self.s(&[d[j]]); } self }
    fn two(self, v: u32) -> Txt { self.s(&[b'0' + (v / 10 % 10) as u8, b'0' + (v % 10) as u8]) }
    fn clock(self, t: f32, sec: bool) -> Txt { let q = t.max(0.0) as u32; let a = self.two(q / 3600 % 24).s(b":").two(q / 60 % 60); if sec { a.s(b":").two(q % 60) } else { a } }
    fn far(self, m: f32) -> Txt { if m < 1000.0 { self.n((m / 10.0).round() * 10.0, 0).s(b" m") } else { self.n(m / 1000.0, 1).s(b" km") } }
}
pub struct Screens { pub q: Vec<f32>, last: Vec<f32>, wide: [f32; 96], names: Vec<Vec<u8>>, o: [f32; 2] }
impl Screens {
    /// `wide`: how far each letter from the space on moves the pen, of its size; `names` the stops'
    pub fn new(wide: &[f32], names: Vec<Vec<u8>>) -> Screens { let mut w = [0.5; 96]; for (a, b) in w.iter_mut().zip(wide) { *a = *b; } Screens { q: Vec::with_capacity(16 * 1400), last: Vec::with_capacity(16 * 1400), wide: w, names, o: [0.0; 2] } }
    fn put(&mut self, x: f32, y: f32, w: f32, h: f32, turn: f32, round: f32, c: C) { let (s, k) = turn.sin_cos(); self.q.extend_from_slice(&[self.o[0] + x, self.o[1] + y, w, h, k, s, round, 0.0, 0.0, 0.0, 0.0, 0.0, c[0], c[1], c[2], c[3]]); }
    /** a plate by its left top corner */ fn plate(&mut self, x: f32, y: f32, w: f32, h: f32, round: f32, c: C) { self.put(x + w * 0.5, y + h * 0.5, w, h, 0.0, round, c); }
    fn len(&self, t: &[u8], size: f32) -> f32 { t.iter().map(|&c| self.wide[(c.max(32) - 32).min(95) as usize]).sum::<f32>() * size }
    /** words, their middle height at y; `side` 0 from x on, 1 about x, 2 up to x */
    fn say(&mut self, x: f32, y: f32, size: f32, side: u32, c: C, t: &[u8]) {
        let mut x = x - self.len(t, size) * [0.0, 0.5, 1.0][side as usize];
        for &l in t { let k = (l.max(32) - 32).min(95) as usize; let w = self.wide[k] * size;
            // (a cell is 64 of the picture's points, the letter 48 high in it, its pen 8 in)
            if k > 0 { let e = size * 64.0 / 48.0; let (u, v) = ((k % 32) as f32 * 8.0, 160.0 + (k / 32) as f32 * 8.0); self.q.extend_from_slice(&[self.o[0] + x + e * 0.5 - size * 8.0 / 48.0, self.o[1] + y, e, e, 1.0, 0.0, 0.0, 1.0, u / 256.0, v / 256.0, (u + 8.0) / 256.0, (v + 8.0) / 256.0, c[0], c[1], c[2], c[3]]); }
            x += w; }
    }
    fn txt(&mut self, x: f32, y: f32, size: f32, side: u32, c: C, t: Txt) { let (b, n) = (t.b, t.n); self.say(x, y, size, side, c, &b[..n]); }
    fn begin(&mut self, k: usize) { let a = AT[k]; self.o = [a[0], a[1]]; self.plate(0.0, 0.0, a[2], a[3], 0.0, BACK); }

    /// drawn again from the block; true when anything has changed since
    pub fn make(&mut self, b: &[f32], c: &[f32], stops: &[f32], due: &[f32]) -> bool {
        std::mem::swap(&mut self.q, &mut self.last); self.q.clear();
        if b[out::LIVE] < 0.5 { for k in 0..4 { self.o = [AT[k][0], AT[k][1]]; self.plate(0.0, 0.0, AT[k][2], AT[k][3], 0.0, [0.0, 0.0, 0.0, 1.0]); } return self.q != self.last; }
        let lamps = b[out::LAMPS] as u32; let quick = (b[out::CLOCK] * 2.0).fract() < 0.5;
        self.radio(b); self.table(b, stops, due); self.speed(b, c, lamps, quick); self.train(b, lamps, quick);
        self.q != self.last
    }
    fn radio(&mut self, b: &[f32]) {
        self.begin(0); self.say(16.0, 34.0, 30.0, 0, GREEN, b"TRAIN RADIO"); self.txt(464.0, 34.0, 30.0, 2, INK, Txt::new().clock(b[out::CLOCK], true));
        self.plate(16.0, 60.0, 448.0, 2.0, 0.0, LINE); self.say(16.0, 92.0, 34.0, 0, INK, b"UNIT 002"); self.say(16.0, 130.0, 26.0, 0, DIM, b"CH 1   CONTROL"); for k in 0..4 { let h = 12.0 + k as f32 * 9.0; self.plate(400.0 + k as f32 * 16.0, 142.0 - h, 10.0, h, 1.0, if k < 3 { GREEN } else { LINE }); }
    }
    fn table(&mut self, b: &[f32], stops: &[f32], due: &[f32]) {
        self.begin(1); self.plate(0.0, 0.0, 640.0, 56.0, 0.0, PLATE); self.say(20.0, 29.0, 28.0, 0, INK, b"TIMETABLE"); self.txt(620.0, 29.0, 32.0, 2, INK, Txt::new().clock(b[out::CLOCK], true));
        let next = b[out::STOP]; let up = b[out::CAB] < 0.5; let n = stops.len();
        // five stops in the order they are met, the next one second
        let at = if next >= 0.0 { next as i32 } else if up { n as i32 } else { -1 };
        for row in 0..5i32 { let k = if up { at - 1 + row } else { at + 1 - row }; let y = 92.0 + row as f32 * 58.0; if k < 0 || k >= n as i32 { continue; } let k = k as usize; let now = row == 1; let gone = row == 0;
            if now { self.plate(10.0, y - 27.0, 620.0, 54.0, 4.0, [0.05, 0.13, 0.20, 1.0]); self.plate(10.0, y - 27.0, 6.0, 54.0, 0.0, BLUE); }
            self.plate(41.0, y - 29.0, 3.0, 58.0, 0.0, LINE); self.put(42.5, y, 15.0, 15.0, 0.0, 7.5, if now { BLUE } else { DIM });
            let name = std::mem::take(&mut self.names); if let Some(t) = name.get(k) { self.say(70.0, y, 30.0, 0, if gone { DIM } else { INK }, t); } self.names = name;
            if let Some(t) = due.get(k) { self.txt(618.0, y, 30.0, 2, if gone { DIM } else { INK }, Txt::new().clock(*t, false)); } }
        self.plate(0.0, 392.0, 640.0, 88.0, 0.0, PLATE);
        if next >= 0.0 { let d = b[out::TO_STOP]; self.say(20.0, 418.0, 20.0, 0, DIM, b"TO THE MARK"); if d.abs() < 100.0 { self.txt(20.0, 452.0, 36.0, 0, if d < 0.0 { AMBER } else { INK }, Txt::new().n(d, 1).s(b" m")); } else { self.txt(20.0, 452.0, 36.0, 0, INK, Txt::new().far(d)); }
            if let Some(t) = due.get(next as usize) { let left = t - b[out::CLOCK]; self.say(330.0, 418.0, 20.0, 0, DIM, if left >= 0.0 { b"TIME LEFT" } else { b"LATE" }); let q = left.abs(); self.txt(330.0, 452.0, 36.0, 0, if left < 0.0 { AMBER } else { INK }, Txt::new().n((q / 60.0).floor(), 0).s(b":").two(q as u32 % 60)); } }
        else { self.say(20.0, 436.0, 28.0, 0, DIM, b"END OF THE LINE"); }
    }
    fn speed(&mut self, b: &[f32], c: &[f32], lamps: u32, quick: bool) {
        self.begin(2); let (x, y, r) = (238.0f32, 218.0f32, 196.0f32); let v = b[out::KMH]; let ok = b[out::ALLOWED]; let lim = b[out::LIMIT];
        // 0 to 140 km/h, from the lower left round to the lower right; turns are from upright, to the right
        let a = |k: f32| (-130.0 + 260.0 * (k / 140.0).clamp(0.0, 1.02)).to_radians(); let over = v > lim + 3.0;
        // the band outside: what it may do here, and what the line allows
        for i in 0..70 { let k = i as f32 * 2.0; let t = a(k + 1.0); let col = if k < ok { if over { AMBER } else { [0.35, 0.42, 0.47, 1.0] } } else if k < lim { AMBER } else { [0.10, 0.12, 0.14, 1.0] }; let col = if k < v && k >= ok { RED } else { col }; self.put(x + (r + 12.0) * t.sin(), y - (r + 12.0) * t.cos(), 17.0, 8.0, t, 0.0, col); }
        { let t = a(lim); self.put(x + (r + 6.0) * t.sin(), y - (r + 6.0) * t.cos(), 5.0, 30.0, t, 1.0, RED); }
        for i in 0..=28 { let k = i as f32 * 5.0; let t = a(k); let big = i % 4 == 0; let l = if big { 24.0 } else if i % 2 == 0 { 16.0 } else { 9.0 }; self.put(x + (r - l * 0.5) * t.sin(), y - (r - l * 0.5) * t.cos(), if big { 4.0 } else { 2.5 }, l, t, 0.0, INK); if big { self.txt(x + (r - 47.0) * t.sin(), y - (r - 47.0) * t.cos(), 27.0, 1, INK, Txt::new().n(k, 0)); } }
        if c[ctl::HOLD] > 2.0 { let t = a(c[ctl::HOLD]); self.put(x + (r + 2.0) * t.sin(), y - (r + 2.0) * t.cos(), 15.0, 15.0, t + 0.785, 1.0, BLUE); }
        let t = a(v); let n = if over { RED } else { INK }; self.put(x + 80.0 * t.sin(), y - 80.0 * t.cos(), 9.0, 172.0, t, 3.0, n); self.put(x + 128.0 * t.sin(), y - 128.0 * t.cos(), 5.0, 96.0, t, 2.0, n); self.put(x, y, 104.0, 104.0, 0.0, 52.0, n); self.put(x, y, 96.0, 96.0, 0.0, 48.0, PLATE); self.txt(x, y, 50.0, 1, n, Txt::new().n(v.floor(), 0)); self.say(x, y + 92.0, 22.0, 1, DIM, b"km/h");
        // to the right: the limit now and next, the stop
        self.plate(474.0, 0.0, 166.0, 424.0, 0.0, PLATE); let lx = 557.0;
        self.put(lx, 62.0, 92.0, 92.0, 0.0, 46.0, RED); self.put(lx, 62.0, 74.0, 74.0, 0.0, 37.0, [0.92, 0.93, 0.94, 1.0]); self.txt(lx, 62.0, 38.0, 1, [0.02, 0.02, 0.02, 1.0], Txt::new().n(lim, 0));
        self.say(lx, 134.0, 20.0, 1, DIM, b"NEXT"); if b[out::TO_LIMIT] < 9e4 { let col = if b[out::NEXT_LIMIT] < lim { AMBER } else { GREEN }; self.txt(lx, 164.0, 36.0, 1, col, Txt::new().n(b[out::NEXT_LIMIT], 0)); self.txt(lx, 194.0, 24.0, 1, INK, Txt::new().far(b[out::TO_LIMIT])); } else { self.say(lx, 164.0, 30.0, 1, DIM, b"-"); }
        // the run down to the mark: a bar 1 km high, its step the square root, as a braking curve goes
        let d = b[out::TO_STOP]; self.plate(490.0, 226.0, 30.0, 186.0, 2.0, BACK); for (m, t) in [(1000.0f32, "1000"), (500.0, "500"), (200.0, "200"), (50.0, "50")] { let y = 412.0 - 186.0 * (m / 1000.0).sqrt(); self.plate(522.0, y, 12.0, 2.0, 0.0, DIM); self.say(540.0, y + 3.0, 17.0, 0, DIM, t.as_bytes()); }
        if d > 0.0 && d < 9e4 { let h = 186.0 * (d / 1000.0).min(1.0).sqrt(); self.plate(490.0, 412.0 - h, 30.0, h, 2.0, if ok < lim { AMBER } else { GREEN }); }
        // the grade, the direction, the messages
        self.say(20.0, 398.0, 22.0, 0, DIM, b"GRADE"); self.txt(108.0, 398.0, 24.0, 0, INK, Txt::new().n(b[out::GRADE], 1)); let k = c[ctl::REVERSER]; self.say(458.0, 398.0, 26.0, 2, if k == 0.0 { AMBER } else { INK }, if k > 0.5 { b"FORWARD" } else if k < -0.5 { b"REVERSE" } else { b"NO DIRECTION" });
        let lock = b[out::LOCK] as usize; let warn = b[out::WARN] as u32;
        let (t, col): (&[u8], C) = if lamps & lamp::DIRECTION != 0 && v > 1.0 { (b"ROLLING AGAINST THE DIRECTION", RED) } else if warn == 1 || warn == 2 { (b"ACKNOWLEDGE", if warn == 2 && quick { RED } else { AMBER }) } else if b[out::RUN + 0] > 0.5 { (b"TOO FAST: BRAKING", RED) } else if over { (b"TOO FAST", RED) } else if lock > 0 { (LOCKS[lock.min(10)].as_bytes(), if lock == 3 || lock == 4 || lock == 10 { RED } else { AMBER }) } else if v > ok + 1.0 { (b"BRAKE", AMBER) } else if lamps & lamp::SLIP != 0 { (b"WHEELS SLIPPING", AMBER) } else if v < 0.1 { (b"READY", GREEN) } else { (b"", INK) };
        self.plate(0.0, 424.0, 640.0, 56.0, 0.0, if t.is_empty() { PLATE } else { [col[0] * 0.22, col[1] * 0.22, col[2] * 0.22, 1.0] }); let size = if t.len() > 34 { 23.0 } else { 30.0 }; self.say(320.0, 453.0, size, 1, col, t);
    }
    fn train(&mut self, b: &[f32], lamps: u32, quick: bool) {
        self.begin(3); self.plate(0.0, 0.0, 640.0, 56.0, 0.0, PLATE); self.say(20.0, 29.0, 28.0, 0, INK, b"TRAIN 002"); self.txt(620.0, 29.0, 26.0, 2, DIM, Txt::new().s(b"FUEL ").n(b[out::FUEL] * 100.0, 0).s(b" %"));
        // the two cars from above, their doors by side: the cab in use to the right
        for k in 0..2 { let x = 30.0 + k as f32 * 294.0; self.plate(x, 84.0, 286.0, 74.0, 10.0, LINE); self.plate(x + 3.0, 87.0, 280.0, 68.0, 8.0, PLATE); let green = (k == 1) == (b[out::CAB] < 0.5); self.say(x + 143.0, 121.0, 24.0, 1, INK, if green { b"002 A" } else { b"002 B" });
            for side in 0..2 { let open = b[out::DOOR_L + side]; let col = if open > 0.02 { if b[out::DOORS] > 1.5 && quick { LINE } else { AMBER } } else { GREEN }; self.plate(x + if k == 1 { 116.0 } else { 116.0 }, if side == 0 { 76.0 } else { 158.0 }, 54.0, 9.0, 2.0, col); }
            let on = b[out::ENGINES] as u32 >> (1 - k) & 1 == 1; self.plate(x + if k == 1 { 196.0 } else { 26.0 }, 104.0, 62.0, 34.0, 4.0, if on { [0.06, 0.24, 0.13, 1.0] } else { [0.24, 0.07, 0.05, 1.0] }); self.say(x + if k == 1 { 227.0 } else { 57.0 }, 121.0, 20.0, 1, if on { GREEN } else { RED }, if on { b"ENG" } else { b"OFF" }); }
        // the engines' turning, the gear
        for k in 0..2 { let y = 196.0 + k as f32 * 38.0; let r = b[out::RPM + k]; self.txt(20.0, y, 22.0, 0, DIM, Txt::new().s(b"ENGINE ").n(k as f32 + 1.0, 0)); self.plate(140.0, y - 11.0, 260.0, 22.0, 2.0, BACK); self.plate(140.0, y - 11.0, 260.0, 1.5, 0.0, LINE); self.plate(140.0, y - 11.0, 260.0 * (r / 2100.0).clamp(0.002, 1.0), 22.0, 2.0, if r > 1870.0 { AMBER } else { BLUE }); self.txt(486.0, y, 24.0, 2, INK, Txt::new().n((r / 10.0).round() * 10.0, 0)); }
        self.say(560.0, 192.0, 20.0, 1, DIM, b"GEAR"); let g = b[out::GEAR]; if b[out::ENGINES] > 0.5 && b[out::KMH] > 0.5 { self.txt(560.0, 232.0, 46.0, 1, INK, Txt::new().n(g, 0)); } else { self.say(560.0, 232.0, 46.0, 1, DIM, b"N"); } let _ = TOP;
        // pull to the right of the middle, brake to the left
        self.say(20.0, 290.0, 22.0, 0, DIM, b"BRAKE"); self.say(620.0, 290.0, 22.0, 2, DIM, b"PULL"); self.plate(20.0, 306.0, 600.0, 26.0, 2.0, BACK); let p = (b[out::PULL] / 80.0).clamp(0.0, 1.0); let q = (b[out::BRAKE] / 140.0).clamp(0.0, 1.0); let r = (b[out::RETARDER] / 140.0).clamp(0.0, 1.0);
        self.plate(320.0, 306.0, 300.0 * p, 26.0, 0.0, GREEN); self.plate(320.0 - 300.0 * q, 306.0, 300.0 * q, 26.0, 0.0, AMBER); self.plate(320.0 - 300.0 * r.min(q), 306.0, 300.0 * r.min(q), 26.0, 0.0, BLUE); self.plate(319.0, 300.0, 2.0, 38.0, 0.0, INK);
        self.txt(320.0, 290.0, 24.0, 1, INK, if b[out::PULL] > 0.5 { Txt::new().n(b[out::PULL], 0).s(b" kN") } else { Txt::new().n(b[out::BRAKE], 0).s(b" kN") });
        // four figures along the foot
        let cells: [(&[u8], Txt, C); 4] = [(b"CYLINDERS", Txt::new().n(b[out::CYL], 1).s(b" / ").n(b[out::CYL + 1], 1), INK), (b"BRAKE PIPE", Txt::new().n(b[out::PIPE], 1).s(b" bar"), if b[out::PIPE] < 3.3 { RED } else { INK }), (b"RESERVOIR", Txt::new().n(b[out::MAIN], 1).s(b" bar"), if b[out::MAIN] < 6.0 { RED } else { INK }), (b"COOLANT", Txt::new().n(b[out::HEAT], 0).s(b" C"), if b[out::HEAT] > 98.0 { RED } else { INK })];
        for (k, (t, x, c)) in cells.into_iter().enumerate() { let l = 14.0 + k as f32 * 154.0; self.plate(l, 356.0, 148.0, 72.0, 3.0, PLATE); self.say(l + 74.0, 376.0, 18.0, 1, DIM, t); self.txt(l + 74.0, 406.0, 28.0, 1, c, x); }
        let t: &[(u32, &[u8])] = &[(lamp::PARK, b"PARKING"), (lamp::HOLDING, b"HOLDING"), (lamp::MAG, b"TRACK BRAKE"), (lamp::SLIP, b"SLIP"), (lamp::HIGH, b"HIGH BEAM")]; let mut x = 14.0; for (bit, w) in t { let on = lamps & bit != 0; let l = self.len(w, 19.0) + 22.0; self.plate(x, 440.0, l, 30.0, 3.0, if on { [0.30, 0.20, 0.03, 1.0] } else { PLATE }); self.say(x + l * 0.5, 456.0, 19.0, 1, if on { AMBER } else { [0.20, 0.24, 0.28, 1.0] }, w); x += l + 6.0; }
    }
}
#[cfg(test)]
mod tests {
    use super::*; use crate::drive::{Drive, Line};
    #[test]
    fn screens() {
        let mut d = Drive::new(); d.line = Line::new(0.0, 10.0, &[0.0; 100], &[0.0; 100], &[80.0; 100], &[300.0, 800.0], &[27100.0, 27300.0]); d.stand(50.0, 0); d.ready(); d.c[ctl::POWER] = 1.0;
        let mut s = Screens::new(&[0.55; 95], vec![b"TEMA HARBOUR".to_vec(), b"TEMA PORT".to_vec()]); let cap = s.q.capacity();
        for k in 0..6000 { d.step(); if k % 8 == 0 { s.make(&d.out, &d.c, &d.line.stops, &d.line.due); } }
        println!("{} plates and letters", s.q.len() / 16); assert!(s.q.len() / 16 < 1400 && s.q.capacity() <= cap.max(s.last.capacity()) && s.q.iter().all(|v| v.is_finite()));
        let n = |v, k| { let t = Txt::new().n(v, k); String::from_utf8(t.b[..t.n].to_vec()).unwrap() }; assert_eq!((n(0.04, 1), n(12.35, 1), n(-3.2, 1), n(100.0, 0), n(0.0, 0)), ("0.0".into(), "12.4".into(), "-3.2".into(), "100".into(), "0".into()));
    }
}
