//! The core's list of everything drawn, and who sees it (docs/core/README.md parts 1 and 2; src/core/scene; Quality.seen).
//!
//! A row is a thing the renderer draws in one go: a mesh, or a kind of instance with all its copies. Its bounds are kept as boxes, one for each square of the
//! ground it has anything in: a road of a 500 m chunk is never behind a wall as one box, but every one of its squares may be. A row is seen when any box of it is in
//! the view and not behind the walls (the occlusion worker's answer, wasm/accra-vis, which has the same boxes by the same numbers).
//!
//! Boxes are flat arrays, looked at four at a time. Nothing is allocated a frame: the arrays grow while things arrive and are used again as they go.

mod copies;
pub use copies::Copies;
use wasm_bindgen::prelude::*;

/// a mesh or a kind is cut into no more than this many squares each way (a bigger one has bigger squares)
const ACROSS: usize = 16;
/// a hole in the arrays: a box no plane has anything of
const HOLE: f32 = -1e30;
/// boxes are this much bigger than what is in them for the view (m): leaves and flags that move in the shader
const PAD: f32 = 0.5;
/// and this much for what stands behind walls (the eye's own moving is seen to there: wasm/accra-vis draw_in)
const SLACK: f32 = 0.25;
const NONE: u32 = u32::MAX;
/// boxes next to each other in the arrays came together and mostly stand together: so many have one box round them, and a run out of the picture is one test, not eight
const RUN: usize = 32;
/// every cascade
const ALL: u8 = 0xff;

const FREE: u8 = 0;
/// its boxes tell
const JUDGED: u8 = 1;
/// nobody knows where it is, or it said so: drawn as ever
const ALWAYS: u8 = 2;

#[derive(Default)]
#[wasm_bindgen]
pub struct Core {
    side: f32,
    // boxes: middle and half, in the world (three's axes); a length that is a multiple of four
    c: [Vec<f32>; 3],
    h: [Vec<f32>; 3],
    /// round each run of them, made again for the runs that were written
    rc: [Vec<f32>; 3],
    rh: [Vec<f32>; 3],
    stale: Vec<u8>,
    again: Vec<u32>,
    row: Vec<u32>,
    next: Vec<u32>,
    /// the asking from which on an answer knows this box
    stamp: Vec<u32>,
    hidden: Vec<u8>,
    /// a bit for each of the sun's cascades a shadow of it may be seen in (all of them until an answer says less)
    shade: Vec<u8>,
    free: Vec<u32>,
    // rows
    head: Vec<u32>,
    state: Vec<u8>,
    seen: Vec<u8>,
    /// 1: it casts the sun's shadow
    cast: Vec<u8>,
    free_rows: Vec<u32>,
    /// boxes put or taken since the occlusion was last told
    touched: Vec<u32>,
    mark: Vec<u8>,
    set_ids: Vec<u32>,
    set_boxes: Vec<f32>,
    set_casts: Vec<u8>,
    gone: Vec<u32>,
    /// rows out of sight, the last asked
    out: Vec<u32>,
    /// in and out: what the page writes for the next call
    io: Vec<u32>,
    /// what is boxed next is this much bigger all round (m): its shader moves it
    grow: f32,
    // working room
    at: Vec<[f32; 3]>,
    squares: Vec<[f32; 6]>,
    in_view: u32,
}

type M = [f32; 16];
const EMPTY: [f32; 6] = [f32::INFINITY, f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];

#[inline]
fn point(m: &M, p: [f32; 3]) -> [f32; 3] {
    [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]
}
/// a box by its middle and half, through a matrix: the box round it
#[inline]
fn moved(m: &M, c: [f32; 3], h: [f32; 3]) -> [f32; 6] {
    let c = point(m, c);
    let e = |i: usize| m[i].abs() * h[0] + m[4 + i].abs() * h[1] + m[8 + i].abs() * h[2];
    let e = [e(0), e(1), e(2)];
    [c[0] - e[0], c[1] - e[1], c[2] - e[2], c[0] + e[0], c[1] + e[1], c[2] + e[2]]
}
#[inline]
fn hold(b: &mut [f32; 6], o: &[f32; 6]) {
    for i in 0..3 {
        b[i] = b[i].min(o[i]);
        b[i + 3] = b[i + 3].max(o[i + 3]);
    }
}
fn matrix(m: &[f32]) -> M {
    let mut a = [0.0; 16];
    a.copy_from_slice(&m[..16]);
    a
}
fn times(a: &M, b: &M) -> M {
    let mut o = [0.0; 16];
    for c in 0..4 {
        for r in 0..4 {
            o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
    }
    o
}
/// the squares a box of the ground is cut into: its corner, a square's side, how many each way
fn squares(b: &[f32; 6], side: f32) -> (f32, f32, f32, usize, usize) {
    let (w, d) = ((b[3] - b[0]).max(0.0), (b[5] - b[2]).max(0.0));
    let s = side.max(w.max(d) / ACROSS as f32 * 1.0001);
    (b[0], b[2], 1.0 / s, ((w / s) as usize + 1).min(ACROSS), ((d / s) as usize + 1).min(ACROSS))
}

#[wasm_bindgen]
impl Core {
    /// `side`: the squares' side (m; Quality.seen)
    #[wasm_bindgen(constructor)]
    pub fn new(side: f32) -> Core { Core { side: side.max(4.0), ..Default::default() } }

    /// a new row; drawn as ever until its bounds are told
    pub fn add(&mut self) -> u32 {
        let r = self.free_rows.pop().unwrap_or_else(|| {
            self.head.push(NONE);
            self.state.push(FREE);
            self.seen.push(0);
            self.cast.push(0);
            self.head.len() as u32 - 1
        });
        self.state[r as usize] = ALWAYS;
        self.cast[r as usize] = 0;
        r
    }
    pub fn drop_row(&mut self, r: u32) {
        self.clear(r);
        self.state[r as usize] = FREE;
        self.free_rows.push(r);
    }
    /// its bounds are not known, or it asked for it
    pub fn always(&mut self, r: u32) {
        self.clear(r);
        self.state[r as usize] = ALWAYS;
    }

    /// whether it casts the sun's shadow: its boxes are told again where that changes
    pub fn casts(&mut self, r: u32, on: bool) {
        if (self.cast[r as usize] != 0) == on { return; }
        self.cast[r as usize] = on as u8;
        let mut k = self.head[r as usize];
        while k != NONE {
            self.stamp[k as usize] = NONE;
            self.hidden[k as usize] = 0;
            self.shade[k as usize] = ALL;
            self.touch(k as usize);
            k = self.next[k as usize];
        }
    }

    /// room for `bytes` that the page writes before the next call; its place in the memory (which may have grown: the views over it are made again)
    pub fn room(&mut self, bytes: usize) -> *mut u32 {
        let n = bytes.div_ceil(4);
        if self.io.len() < n { self.io.resize(n, 0); }
        self.io.as_mut_ptr()
    }

    /// how far a shader moves what is boxed next (m)
    pub fn pad(&mut self, m: f32) { self.grow = m.max(0.0); }

    /// one box in its own axes, through its matrix
    pub fn whole(&mut self, r: u32, x0: f32, y0: f32, z0: f32, x1: f32, y1: f32, z1: f32, m: &[f32]) {
        self.clear(r);
        let b = moved(&matrix(m), [(x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5], [(x1 - x0) * 0.5, (y1 - y0) * 0.5, (z1 - z0) * 0.5]);
        self.put(r, &b);
        self.state[r as usize] = JUDGED;
    }

    /// A mesh from its own corners, in the room: `n` corners of three `kind`s (0 f32, 1 i16, 2 u16, 3 i8, 4 u8), `stride` bytes apart, times `scale`; then at byte `at` its
    /// `ni` numbers of 2 or 4 bytes (`wide`; `ni` 0: every three corners a triangle). Returns the half diagonal of all of it, in its own axes
    #[allow(clippy::too_many_arguments)]
    pub fn mesh(&mut self, r: u32, n: usize, kind: u8, stride: usize, scale: f32, at: usize, ni: usize, wide: bool, m: &[f32]) -> f32 {
        self.clear(r);
        let m = matrix(m);
        let (mut own, mut all) = (EMPTY, EMPTY);
        let mut pts = std::mem::take(&mut self.at);
        pts.clear();
        // SAFETY: the room is this long and the page wrote it; any bytes are a number of these kinds
        let bytes = unsafe { std::slice::from_raw_parts(self.io.as_ptr() as *const u8, self.io.len() * 4) };
        for i in 0..n {
            let b = &bytes[i * stride..];
            let p: [f32; 3] = match kind {
                0 => [0, 4, 8].map(|k| f32::from_le_bytes([b[k], b[k + 1], b[k + 2], b[k + 3]])),
                1 => [0, 2, 4].map(|k| i16::from_le_bytes([b[k], b[k + 1]]) as f32 * scale),
                2 => [0, 2, 4].map(|k| u16::from_le_bytes([b[k], b[k + 1]]) as f32 * scale),
                3 => [0, 1, 2].map(|k| b[k] as i8 as f32 * scale),
                _ => [0, 1, 2].map(|k| b[k] as f32 * scale),
            };
            hold(&mut own, &[p[0], p[1], p[2], p[0], p[1], p[2]]);
            let w = point(&m, p);
            hold(&mut all, &[w[0], w[1], w[2], w[0], w[1], w[2]]);
            pts.push(w);
        }
        if n == 0 || !(all[3] - all[0]).is_finite() || !(all[5] - all[2]).is_finite() || !(all[4] - all[1]).is_finite() {
            self.at = pts;
            self.state[r as usize] = ALWAYS;
            return -1.0;
        }
        let (gx, gz, k, nx, nz) = squares(&all, self.side);
        if nx * nz == 1 {
            self.put(r, &all);
        } else {
            let mut sq = std::mem::take(&mut self.squares);
            sq.clear();
            sq.resize(nx * nz, EMPTY);
            let ix = |i: usize| -> usize { if ni == 0 { i } else if wide { let b = &bytes[at + i * 4..]; u32::from_le_bytes([b[0], b[1], b[2], b[3]]) as usize } else { let b = &bytes[at + i * 2..]; u16::from_le_bytes([b[0], b[1]]) as usize } };
            for t in 0..(if ni == 0 { n } else { ni }) / 3 {
                let (a, b, c) = (ix(t * 3), ix(t * 3 + 1), ix(t * 3 + 2));
                if a >= n || b >= n || c >= n { continue; }
                let (a, b, c) = (pts[a], pts[b], pts[c]);
                // (a triangle belongs to the square its middle is in, whole)
                let i = ((((a[0] + b[0] + c[0]) / 3.0 - gx) * k) as usize).min(nx - 1);
                let j = ((((a[2] + b[2] + c[2]) / 3.0 - gz) * k) as usize).min(nz - 1);
                let s = &mut sq[j * nx + i];
                for p in [a, b, c] { hold(s, &[p[0], p[1], p[2], p[0], p[1], p[2]]); }
            }
            for s in &sq { if s[0] <= s[3] { self.put(r, s); } }
            self.squares = sq;
        }
        self.at = pts;
        self.state[r as usize] = JUDGED;
        ((own[3] - own[0]).powi(2) + (own[4] - own[1]).powi(2) + (own[5] - own[2]).powi(2)).sqrt() * 0.5
    }

    /// `n` faces of four corners each, the first corners of all, then the second of all, and so on, in the room: as `mesh` has them
    pub fn faces(&mut self, r: u32, n: usize, kind: u8, stride: usize, scale: f32, m: &[f32]) -> f32 {
        let at = n * 4 * stride;
        self.room(at + n * 24);
        // (a face is two triangles by the numbers of its corners)
        let w = at / 4;
        for i in 0..n {
            for (k, c) in [0, 1, 2, 0, 2, 3].into_iter().enumerate() { self.io[w + i * 6 + k] = (c * n + i) as u32; }
        }
        self.mesh(r, n * 4, kind, stride, scale, at, n * 6, true, m)
    }

    /// A kind's `n` copies, their matrices in the room (16 numbers each), what they are copies of being this box in its own axes; `m` where they all stand
    #[allow(clippy::too_many_arguments)]
    pub fn copies(&mut self, r: u32, n: usize, x0: f32, y0: f32, z0: f32, x1: f32, y1: f32, z1: f32, m: &[f32]) {
        self.clear(r);
        self.state[r as usize] = JUDGED;
        let m = matrix(m);
        let (c, h) = ([(x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5], [(x1 - x0) * 0.5, (y1 - y0) * 0.5, (z1 - z0) * 0.5]);
        // SAFETY: as in `mesh`; any bits are an f32
        let f = unsafe { std::slice::from_raw_parts(self.io.as_ptr() as *const f32, self.io.len()) };
        let one = |i: usize| -> Option<[f32; 6]> {
            let a = matrix(&f[i * 16..i * 16 + 16]);
            // (a copy of no size is not there)
            if a[0].abs() + a[1].abs() + a[2].abs() + a[4].abs() + a[5].abs() + a[6].abs() + a[8].abs() + a[9].abs() + a[10].abs() < 1e-6 { return None; }
            Some(moved(&times(&m, &a), c, h))
        };
        let mut mid = EMPTY;
        let mut bad = false;
        for i in 0..n {
            if let Some(b) = one(i) {
                bad |= !(b[0] + b[1] + b[2] + b[3] + b[4] + b[5]).is_finite();
                let p = [(b[0] + b[3]) * 0.5, 0.0, (b[2] + b[5]) * 0.5];
                hold(&mut mid, &[p[0], 0.0, p[2], p[0], 0.0, p[2]]);
            }
        }
        if bad { self.state[r as usize] = ALWAYS; return; }
        if mid[0] > mid[3] { return; }
        let (gx, gz, k, nx, nz) = squares(&mid, self.side * 0.5);
        let mut sq = std::mem::take(&mut self.squares);
        sq.clear();
        sq.resize(nx * nz, EMPTY);
        for i in 0..n {
            if let Some(b) = one(i) {
                let i = ((((b[0] + b[3]) * 0.5 - gx) * k) as usize).min(nx - 1);
                let j = ((((b[2] + b[5]) * 0.5 - gz) * k) as usize).min(nz - 1);
                hold(&mut sq[j * nx + i], &b);
            }
        }
        for s in &sq { if s[0] <= s[3] { self.put(r, s); } }
        self.squares = sq;
    }

    /// Who is out of sight of this picture (`vp` projection times view): how many rows, their numbers at `out_ptr`. A row that is drawn as ever is never among them.
    /// `good`: which of the occlusion's answers still hold: 2 all, 1 those of boxes wholly within what was drawn then (the camera has turned past it), 0 none (the eye has gone too far)
    pub fn look(&mut self, vp: &[f32], good: u8) -> usize {
        let p = planes(&matrix(vp));
        self.seen.fill(0);
        self.in_view = 0;
        self.runs();
        let n = self.row.len();
        debug_assert!(n % 4 == 0);
        for t in (0..self.rc[0].len()).step_by(4) {
            let mut some = four(&self.rc, &self.rh, &p, t);
            while some != 0 {
                let from = (t + some.trailing_zeros() as usize) * RUN;
                some &= some - 1;
                for i in (from..(from + RUN).min(n)).step_by(4) {
                    let mut bits = four(&self.c, &self.h, &p, i);
                    while bits != 0 {
                        let k = i + bits.trailing_zeros() as usize;
                        bits &= bits - 1;
                        self.in_view += 1;
                        if self.hidden[k] == 0 || self.hidden[k] > good { self.seen[self.row[k] as usize] = 1; }
                    }
                }
            }
        }
        self.out.clear();
        for r in 0..self.state.len() { if self.state[r] == JUDGED && self.seen[r] == 0 { self.out.push(r as u32); } }
        self.out.len()
    }
    pub fn out_ptr(&self) -> *const u32 { self.out.as_ptr() }

    /// What the occlusion is to be told before it is asked the `seq`th time: boxes put (`set_ids`, `set_boxes`, six numbers each) and taken (`gone`). True when there is any
    pub fn changes(&mut self, seq: u32) -> bool {
        self.set_ids.clear();
        self.set_boxes.clear();
        self.set_casts.clear();
        self.gone.clear();
        for &i in &self.touched {
            let k = i as usize;
            self.mark[k] = 0;
            if self.row[k] == NONE { self.gone.push(i); continue; }
            self.stamp[k] = seq;
            self.set_ids.push(i);
            self.set_casts.push(self.cast[self.row[k] as usize]);
            for a in 0..3 { self.set_boxes.push(self.c[a][k] - self.h[a][k] - SLACK); }
            for a in 0..3 { self.set_boxes.push(self.c[a][k] + self.h[a][k] + SLACK); }
        }
        self.touched.clear();
        !(self.set_ids.is_empty() && self.gone.is_empty())
    }
    pub fn changed_ids(&self) -> Vec<u32> { self.set_ids.clone() }
    pub fn changed_boxes(&self) -> Vec<f32> { self.set_boxes.clone() }
    pub fn changed_casts(&self) -> Vec<u8> { self.set_casts.clone() }
    pub fn changed_gone(&self) -> Vec<u32> { self.gone.clone() }

    /// the occlusion's answer to the `seq`th asking, a byte a box in the room (1: behind the walls, 2: as far as was drawn then: wasm/accra-vis cull). A box that came after the asking is not hidden by it
    pub fn answer(&mut self, seq: u32, n: usize) {
        // SAFETY: as in `mesh`
        let b = unsafe { std::slice::from_raw_parts(self.io.as_ptr() as *const u8, self.io.len() * 4) };
        for i in 0..self.hidden.len() { self.hidden[i] = if i < n && self.stamp[i] <= seq && self.row[i] != NONE { b[i] } else { 0 }; }
    }
    /// and its answer about the shadows, the same way: a bit a cascade where the box's shadow may be seen (wasm/accra-vis shade)
    pub fn answer_shades(&mut self, seq: u32, n: usize) {
        // SAFETY: as in `mesh`
        let b = unsafe { std::slice::from_raw_parts(self.io.as_ptr() as *const u8, self.io.len() * 4) };
        for i in 0..self.shade.len() { self.shade[i] = if i < n && self.stamp[i] <= seq && self.row[i] != NONE { b[i] } else { ALL }; }
    }
    /// The casters no shadow of which is seen in some of the sun's first `cascades`: how many, at `out_ptr` two numbers each: the row, and a bit for each cascade it is left out of
    pub fn unshaded(&mut self, cascades: u32) -> usize {
        let every = ((1u32 << cascades) - 1) as u8;
        self.seen.fill(0);
        for i in 0..self.row.len() { if self.row[i] != NONE { self.seen[self.row[i] as usize] |= self.shade[i]; } }
        self.out.clear();
        for r in 0..self.state.len() {
            let not = every & !self.seen[r];
            if self.state[r] == JUDGED && self.cast[r] != 0 && not != 0 { self.out.extend([r as u32, not as u32]); }
        }
        self.out.len() / 2
    }
    /// the eye went too far from where it asked, or nothing is asked any more
    pub fn forget(&mut self) { self.hidden.fill(0); self.shade.fill(ALL); }

    pub fn rows(&self) -> usize { self.state.iter().filter(|&&s| s != FREE).count() }
    pub fn judged(&self) -> usize { self.state.iter().filter(|&&s| s == JUDGED).count() }
    pub fn boxes(&self) -> usize { self.row.len() - self.free.len() }
    pub fn boxes_in_view(&self) -> u32 { self.in_view }
    pub fn boxes_hidden(&self) -> usize { self.hidden.iter().filter(|&&h| h != 0).count() }
    /// a row's boxes (for a drawing of them): six numbers each, then 1 where it is behind the walls
    pub fn boxes_of(&self, r: u32) -> Vec<f32> {
        let mut o = Vec::new();
        let mut k = self.head[r as usize];
        while k != NONE {
            let i = k as usize;
            for a in 0..3 { o.push(self.c[a][i] - self.h[a][i]); }
            for a in 0..3 { o.push(self.c[a][i] + self.h[a][i]); }
            o.push(self.hidden[i] as f32);
            k = self.next[i];
        }
        o
    }
}

impl Core {
    fn put(&mut self, r: u32, b: &[f32; 6]) {
        let k = match self.free.pop() {
            Some(k) => k as usize,
            None => {
                let k = self.row.len();
                for a in 0..3 { self.c[a].resize(k + 4, 0.0); self.h[a].resize(k + 4, HOLE); }
                self.row.resize(k + 4, NONE);
                self.next.resize(k + 4, NONE);
                self.stamp.resize(k + 4, NONE);
                self.hidden.resize(k + 4, 0);
                self.shade.resize(k + 4, ALL);
                self.mark.resize(k + 4, 0);
                for j in (k + 1..k + 4).rev() { self.free.push(j as u32); }
                k
            }
        };
        for a in 0..3 { self.c[a][k] = (b[a] + b[a + 3]) * 0.5; self.h[a][k] = (b[a + 3] - b[a]) * 0.5 + self.grow; }
        self.row[k] = r;
        self.next[k] = self.head[r as usize];
        self.head[r as usize] = k as u32;
        self.stamp[k] = NONE;
        self.hidden[k] = 0;
        self.shade[k] = ALL;
        self.touch(k);
        self.wrote(k);
    }
    fn wrote(&mut self, k: usize) {
        let r = k / RUN;
        if r >= self.stale.len() {
            self.stale.resize((r + 4) & !3, 0);
            for a in 0..3 { self.rc[a].resize(self.stale.len(), 0.0); self.rh[a].resize(self.stale.len(), HOLE); }
        }
        if self.stale[r] == 0 { self.stale[r] = 1; self.again.push(r as u32); }
    }
    /// the box round each run something of which was put or taken
    fn runs(&mut self) {
        for &r in &self.again {
            let r = r as usize;
            self.stale[r] = 0;
            let l = r * RUN..((r + 1) * RUN).min(self.row.len());
            for a in 0..3 {
                let (mut lo, mut hi) = (f32::INFINITY, f32::NEG_INFINITY);
                for i in l.clone() { if self.row[i] != NONE { lo = lo.min(self.c[a][i] - self.h[a][i]); hi = hi.max(self.c[a][i] + self.h[a][i]); } }
                // (a hair wider: the sums round. None left: a hole)
                (self.rc[a][r], self.rh[a][r]) = if lo <= hi { ((lo + hi) * 0.5, (hi - lo) * 0.5 + 0.01) } else { (0.0, HOLE) };
            }
        }
        self.again.clear();
    }
    fn clear(&mut self, r: u32) {
        let mut k = std::mem::replace(&mut self.head[r as usize], NONE);
        while k != NONE {
            let i = k as usize;
            k = self.next[i];
            self.row[i] = NONE;
            self.next[i] = NONE;
            for a in 0..3 { self.c[a][i] = 0.0; self.h[a][i] = HOLE; }
            self.hidden[i] = 0;
            self.stamp[i] = NONE;
            self.free.push(i as u32);
            self.touch(i);
            self.wrote(i);
        }
    }
    fn touch(&mut self, k: usize) { if self.mark[k] == 0 { self.mark[k] = 1; self.touched.push(k as u32); } }
}

/// of four boxes from `i` on, which have anything on the inner side of every plane: a bit each
#[cfg(target_arch = "wasm32")]
#[inline]
fn four(c: &[Vec<f32>; 3], h: &[Vec<f32>; 3], p: &[[f32; 4]; 5], i: usize) -> u32 {
    use core::arch::wasm32::*;
    // SAFETY: the arrays' length is a multiple of four and `i` below it
    unsafe {
        let l = |v: &Vec<f32>| v128_load(v.as_ptr().add(i) as *const v128);
        let (x, y, z, a, b, d) = (l(&c[0]), l(&c[1]), l(&c[2]), l(&h[0]), l(&h[1]), l(&h[2]));
        let mut m = i32x4_splat(-1);
        for q in p {
            let near = f32x4_add(f32x4_add(f32x4_mul(f32x4_splat(q[0]), x), f32x4_mul(f32x4_splat(q[1]), y)), f32x4_add(f32x4_mul(f32x4_splat(q[2]), z), f32x4_splat(q[3] + PAD * (q[0].abs() + q[1].abs() + q[2].abs()))));
            let wide = f32x4_add(f32x4_add(f32x4_mul(f32x4_splat(q[0].abs()), a), f32x4_mul(f32x4_splat(q[1].abs()), b)), f32x4_mul(f32x4_splat(q[2].abs()), d));
            m = v128_and(m, f32x4_ge(f32x4_add(near, wide), f32x4_splat(0.0)));
            if !v128_any_true(m) { return 0; }
        }
        i32x4_bitmask(m) as u32
    }
}
#[cfg(not(target_arch = "wasm32"))]
fn four(c: &[Vec<f32>; 3], h: &[Vec<f32>; 3], p: &[[f32; 4]; 5], i: usize) -> u32 { plain(c, h, p, i) }
/// the same, one after another
#[allow(dead_code)]
fn plain(c: &[Vec<f32>; 3], h: &[Vec<f32>; 3], p: &[[f32; 4]; 5], i: usize) -> u32 {
    (0..4).filter(|&j| p.iter().all(|q| (0..3).map(|a| q[a] * c[a][i + j] + q[a].abs() * (h[a][i + j] + PAD)).sum::<f32>() + q[3] >= 0.0)).map(|j| 1 << j).sum()
}

/// the picture's sides and what is behind the eye (its far side is not asked: three's own test has it), facing in, not made to a length
fn planes(m: &M) -> [[f32; 4]; 5] {
    let row = |i: usize| [m[i], m[4 + i], m[8 + i], m[12 + i]];
    let (a, b, w) = (row(0), row(1), row(3));
    let sum = |s: f32, r: [f32; 4]| [w[0] + s * r[0], w[1] + s * r[1], w[2] + s * r[2], w[3] + s * r[3]];
    [sum(1.0, a), sum(-1.0, a), sum(1.0, b), sum(-1.0, b), w]
}

#[cfg(test)]
mod tests {
    use super::*;
    const ONE: M = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    /// an eye at the origin that looks down -z, 90 degrees
    const VP: M = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, -1.0, 0.0, 0.0, -0.2, 0.0];

    fn give(c: &mut Core, f: &[f32], ix: &[u32]) -> usize {
        c.room((f.len() + ix.len()) * 4);
        for (i, v) in f.iter().enumerate() { c.io[i] = v.to_bits(); }
        c.io[f.len()..f.len() + ix.len()].copy_from_slice(ix);
        f.len() * 4
    }
    /// a flat strip of the ground along x, `n` squares of `s` m, from (x, z)
    fn strip(x: f32, z: f32, s: f32, n: usize) -> (Vec<f32>, Vec<u32>) {
        let (mut f, mut ix) = (Vec::new(), Vec::new());
        for i in 0..n {
            let (a, k) = (x + i as f32 * s, i as u32 * 4);
            f.extend([a, 0.0, z, a + s, 0.0, z, a + s, 0.0, z + s, a, 0.0, z + s]);
            ix.extend([k, k + 1, k + 2, k, k + 2, k + 3]);
        }
        (f, ix)
    }
    fn out(c: &mut Core) -> Vec<u32> { c.look(&VP, 2); c.out.clone() }

    #[test]
    fn what_is_beside_or_behind_is_out_of_sight_and_the_unknown_is_not() {
        let mut c = Core::new(64.0);
        let (a, b, d, e) = (c.add(), c.add(), c.add(), c.add());
        c.whole(a, -1.0, -1.0, -21.0, 1.0, 1.0, -19.0, &ONE);
        c.whole(b, -1.0, -1.0, 19.0, 1.0, 1.0, 21.0, &ONE);
        c.whole(d, 50.0, -1.0, -21.0, 52.0, 1.0, -19.0, &ONE);
        assert_eq!(out(&mut c), [b, d]);
        assert_eq!(c.rows(), 4);
        c.always(b);
        assert_eq!(out(&mut c), [d]);
        c.drop_row(d);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        let f = c.add();
        assert_eq!(f, d);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        let _ = e;
    }

    #[test]
    fn a_mesh_is_cut_into_squares_and_every_one_must_be_hidden() {
        let mut c = Core::new(64.0);
        let r = c.add();
        let (f, ix) = strip(-250.0, -100.0, 10.0, 50);
        let at = give(&mut c, &f, &ix);
        let half = c.mesh(r, f.len() / 3, 0, 12, 1.0, at, ix.len(), true, &ONE);
        assert!((half - (500.0f32.powi(2) + 100.0).sqrt() * 0.5).abs() < 0.01);
        assert_eq!(c.boxes(), 8);
        // every triangle is in a box of it
        let b = c.boxes_of(r);
        for t in ix.chunks_exact(3) {
            assert!(b.chunks_exact(7).any(|b| t.iter().all(|&i| { let p = &f[i as usize * 3..]; p[0] >= b[0] - 0.01 && p[0] <= b[3] + 0.01 && p[2] >= b[2] - 0.01 && p[2] <= b[5] + 0.01 })));
        }
        assert!(c.changes(1));
        assert_eq!((c.set_ids.len(), c.gone.len()), (8, 0));
        // all but one behind a wall: seen; all: not
        let ids = c.set_ids.clone();
        c.look(&VP, 2);
        let seen: Vec<u32> = ids.iter().copied().filter(|&i| plain(&c.c, &c.h, &planes(&VP), i as usize / 4 * 4) & (1 << (i % 4)) != 0).collect();
        assert!(seen.len() > 1 && seen.len() < 8);
        c.room(16);
        for x in c.io.iter_mut() { *x = 0; }
        let say = |c: &mut Core, l: &[u32]| { let mut b = [0u8; 16]; for &i in l { b[i as usize] = 1; } for (k, w) in b.chunks_exact(4).enumerate() { c.io[k] = u32::from_le_bytes([w[0], w[1], w[2], w[3]]); } };
        say(&mut c, &seen[1..]);
        c.answer(1, 16);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        say(&mut c, &seen);
        c.answer(1, 16);
        assert_eq!(out(&mut c), [r]);
        c.forget();
        assert_eq!(out(&mut c), [] as [u32; 0]);
    }

    #[test]
    fn faces_by_their_corners_and_room_for_a_shader() {
        let mut c = Core::new(64.0);
        let r = c.add();
        // two upright faces, 10 m wide, 200 m apart
        let f = |k: usize| -> [f32; 6] { let x = if k == 1 || k == 2 { 10.0 } else { 0.0 }; let y = if k > 1 { 3.0 } else { 0.0 }; [x, y, -50.0, x + 200.0, y, -50.0] };
        let all: Vec<f32> = (0..4).flat_map(f).collect();
        give(&mut c, &all, &[]);
        c.pad(2.0);
        c.faces(r, 2, 0, 12, 1.0, &ONE);
        c.pad(0.0);
        let b = c.boxes_of(r);
        assert_eq!(b.len(), 14);
        assert!(b.chunks_exact(7).any(|b| (b[0] - 198.0).abs() < 1e-3 && (b[3] - 212.0).abs() < 1e-3 && (b[4] - 5.0).abs() < 1e-3));
        assert!(b.chunks_exact(7).any(|b| (b[0] + 2.0).abs() < 1e-3 && (b[3] - 12.0).abs() < 1e-3));
    }

    #[test]
    fn an_answer_does_not_reach_what_came_after_it() {
        let mut c = Core::new(64.0);
        let r = c.add();
        c.whole(r, -1.0, -1.0, -21.0, 1.0, 1.0, -19.0, &ONE);
        c.changes(1);
        c.room(4);
        c.io[0] = 0x0101_0101;
        // (it is another thing now, in the same place of the arrays)
        c.drop_row(r);
        let s = c.add();
        c.whole(s, -1.0, -1.0, -11.0, 1.0, 1.0, -9.0, &ONE);
        c.answer(1, 4);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        c.changes(2);
        c.answer(1, 4);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        c.answer(2, 4);
        assert_eq!(out(&mut c), [s]);
    }

    #[test]
    fn copies_stand_where_their_matrices_say() {
        let mut c = Core::new(64.0);
        let r = c.add();
        let put = |x: f32, z: f32, s: f32| { let mut m = ONE; m[0] = s; m[5] = s; m[10] = s; m[12] = x; m[14] = z; m };
        let l = [put(0.0, 200.0, 1.0), put(100.0, 300.0, 2.0), put(0.0, -50.0, 0.0)];
        give(&mut c, &l.concat(), &[]);
        c.copies(r, 3, -1.0, 0.0, -1.0, 1.0, 4.0, 1.0, &ONE);
        // (the one in front has no size)
        assert_eq!(out(&mut c), [r]);
        let b = c.boxes_of(r);
        assert_eq!(b.len(), 14);
        assert!(b.chunks_exact(7).any(|b| (b[0] - 98.0).abs() < 1e-3 && (b[4] - 8.0).abs() < 1e-3));
        give(&mut c, &[l[0], put(0.0, -50.0, 1.0)].concat(), &[]);
        c.copies(r, 2, -1.0, 0.0, -1.0, 1.0, 4.0, 1.0, &ONE);
        assert_eq!(out(&mut c), [] as [u32; 0]);
        c.copies(r, 0, -1.0, 0.0, -1.0, 1.0, 4.0, 1.0, &ONE);
        assert_eq!(out(&mut c), [r]);
        assert_eq!(c.boxes(), 0);
    }

    /// the boxes by runs and one by one: the same are in the picture, while they come, go and come again
    #[test]
    fn runs_leave_out_nothing_that_is_seen() {
        let (mut c, mut q, p) = (Core::new(64.0), 7u32, planes(&VP));
        let mut any = |to: f32| { q ^= q << 13; q ^= q >> 17; q ^= q << 5; (q % 10_000) as f32 / 10_000.0 * to };
        let rows: Vec<u32> = (0..900).map(|_| c.add()).collect();
        for round in 0..4 {
            for (n, &r) in rows.iter().enumerate() {
                if round > 0 && n % 3 != round % 3 { continue; }
                c.clear(r);
                if round == 2 && n % 2 == 0 { continue; }
                let (x, y, z, s) = (any(800.0) - 400.0, any(60.0) - 30.0, any(800.0) - 400.0, any(9.0));
                c.state[r as usize] = JUDGED; c.put(r, &[x, y, z, x + s, y + s, z + s]);
            }
            c.look(&VP, 2);
            let one: u32 = (0..c.row.len()).step_by(4).map(|i| plain(&c.c, &c.h, &p, i).count_ones()).sum();
            assert!(one > 20 && c.in_view == one, "{} {}", one, c.in_view);
        }
    }
    #[test]
    fn small_numbers_and_broken_ones() {
        let mut c = Core::new(64.0);
        let r = c.add();
        // three corners of i16, in decimetres
        let v: [i16; 9] = [-10, 0, -200, 10, 0, -200, 0, 10, -200];
        c.room(18);
        for (i, w) in v.chunks(2).enumerate() { c.io[i] = (w[0] as u16 as u32) | ((*w.get(1).unwrap_or(&0) as u16 as u32) << 16); }
        assert!((c.mesh(r, 3, 1, 6, 0.1, 0, 0, false, &ONE) - (4.0f32 + 1.0).sqrt() * 0.5).abs() < 1e-3);
        assert_eq!(c.boxes(), 1);
        give(&mut c, &[f32::NAN, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, f32::INFINITY], &[]);
        assert_eq!(c.mesh(r, 3, 0, 12, 1.0, 0, 0, false, &ONE), -1.0);
        assert_eq!(c.judged(), 0);
    }

    #[test]
    fn a_caster_is_left_out_of_the_cascades_none_of_its_boxes_shades() {
        let mut c = Core::new(64.0);
        let one: Vec<f32> = vec![1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];
        let (a, b, d) = (c.add(), c.add(), c.add());
        for r in [a, b, d] { c.whole(r, 0., 0., 0., 1., 1., 1., &one); }
        c.casts(a, true);
        c.casts(b, true);
        assert!(c.changes(1));
        assert_eq!(c.changed_casts().iter().map(|&x| x as u32).sum::<u32>(), 2);
        assert_eq!(c.unshaded(3), 0);
        let n = c.row.len();
        c.room(n);
        let at = |c: &Core, r: u32| c.head[r as usize] as usize;
        let mut ans = vec![7u8; n];
        ans[at(&c, a)] = 0b010;
        ans[at(&c, d)] = 0;
        for (i, w) in ans.chunks(4).enumerate() { c.io[i] = w.iter().enumerate().map(|(k, &x)| (x as u32) << (8 * k)).sum(); }
        c.answer_shades(1, n);
        assert_eq!(c.unshaded(3), 1);
        assert_eq!(c.out, [a, 0b101]);
        // (boxed again after the asking: drawn in all of them until asked about again)
        c.whole(a, 0., 0., 0., 2., 1., 1., &one);
        assert_eq!(c.unshaded(3), 0);
    }
}
