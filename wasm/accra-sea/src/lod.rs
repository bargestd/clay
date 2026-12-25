//! How finely the sea's three meshes are drawn (Kobina, 24 Dec 2026: "make this even faster ... LODs"): the open sea's grid, the surf's own
//! mesh and the wash's ribbon had one lattice each, drawn whole however small its cells came out on the picture: 690,000 triangles over
//! 1.2 million pixels, and the sea's pixels were shaded several times over for their edges. Here each is in pieces, and a frame takes for each
//! piece in view a level whose cells come out some pixels wide (Quality.seaLod). Small index lists serve all pieces; a piece is three
//! numbers, and the vertex shader works out its place (src/render/gpuocean/surfMesh.wgsl vs_grid_lod, vs_sheet_lod, vs_wash_lod).
//! Two pieces side by side are never more than a level apart, and the finer one's edge falls on the coarser one's: no cracks.
use crate::js::root;
use crate::sheet::{AHEAD, BACK, DOWN, ROWS, TOP, UNDER};

/// cells a side of a piece of the grid
pub const BLOCK: usize = 8;
/// how far the grid goes, m, and the most pieces of all three meshes there may be in a frame (sea.ts has room for as many)
const FAR: f64 = 150e3;
pub const MOST: usize = 8192;
/// columns of a piece of the shore's two meshes, the levels of its rows, and of its columns (1, 2, 4, 8)
pub const CHUNK: usize = 16;
const FINE: usize = 3;
const WIDE: usize = 4;
/// the ribbon's rows (surfMesh.wgsl washRow): two for its hanging edge, ten over the hand-over, the wash's own nodes, and the last four of
/// those by halves
pub const WASH: usize = 79;
/// room for the waves' sideways shift, m
const PAD: f64 = 4.0;
/// how large a row of the surf's mesh and of the ribbon is, m (surfMesh.wgsl SURF_ROW, WASH_ROW)
const SURF_ROW: f64 = 0.35;
const WASH_ROW: f64 = 0.38;
/// the most strips (swell.rs strips)
const STRIPS: usize = 10;
/// between which rows of the surf's mesh its lip is torn (ocean.wgsl fsMain, tipK over 0.62: three rows before its tip to two after)
const TORN: (usize, usize) = (BACK + 5, BACK + 12);

/// where the grid is let down under the surf's own mesh and the wash's ribbon (surf.wgsl sheetOver): round the film, to `out` m off the shore
pub struct Cover<'a> { pub at: [f64; 2], pub r: f64, pub out: f64, pub shore: &'a [[f32; 4]] }
impl Cover<'_> {
    /// whether all of a block is, its middle at `m`, `half` m to its corners, `cell` the widest its waves are held to
    fn all(&self, m: [f64; 2], half: f64, cell: impl FnOnce() -> f64) -> bool {
        // (first for no cell at all, which costs nothing: most blocks are nowhere near)
        let in_round = root(m[0] - self.at[0], m[1] - self.at[1]) + half - self.r + 4.0;
        if in_round >= -0.5 { return false; }
        let a = 2.5 * cell() + 0.5;
        if in_round >= -a { return false; }
        // (how far off the shore, on either side: off a tip or a jetty's end the nearest stretch does not say which side it is on)
        self.shore.windows(2).any(|w| {
            let (p, q) = ([w[0][0] as f64, w[0][1] as f64], [w[1][0] as f64, w[1][1] as f64]);
            let (d, e) = ([q[0] - p[0], q[1] - p[1]], [m[0] - p[0], m[1] - p[1]]);
            let t = ((d[0] * e[0] + d[1] * e[1]) / (d[0] * d[0] + d[1] * d[1]).max(1e-9)).clamp(0.0, 1.0);
            let g = [e[0] - d[0] * t, e[1] - d[1] * t];
            (g[0] * g[0] + g[1] * g[1]).sqrt() + half - self.out + 2.0 < -a
        })
    }
}

fn smooth(a: f64, b: f64, x: f64) -> f64 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// who looks: the eye in the local frame, how high it is over the still water (or under it), pixels a metre takes a metre off, and how many
/// pixels wide a cell is to be (0: every cell there is), `plain`: how far those may grow where that is not seen (Quality.seaPlain)
#[derive(Clone, Copy)]
pub struct Sight { pub x: f64, pub h: f64, pub z: f64, pub px: f64, pub want: f64, pub plain: f64 }
impl Sight {
    /// how much larger a cell `d` m off is, by how far down one looks at it (ocean.wgsl lodDown, line for line): from above no crest stands against what
    /// lies behind it, and at twice the size nobody sees it; along the water by a third, for there the low crests go (24 Dec 2026)
    fn down(&self, d: f64) -> f64 { 1.0 + self.plain * (0.3333 + 0.6667 * smooth(0.2, 0.6, self.h / d)) }
}

/// how wide the grid's cells may be `r` m from under the eye, `cell` the widest it has near by (ocean.wgsl cellSeen, line for line: the waves in the
/// meshes are held to it, and no cell there is wider)
pub fn cell_at(s: &Sight, r: f64, cell: f64) -> f64 {
    let d = (r * r + s.h * s.h).sqrt() + 0.01;
    let least = cell * if d >= 16.0 { 1.0 } else { (d / 16.0).powf(0.6).max(0.125) };
    if s.want <= 0.0 { return least.max(0.025 * d); }
    let px = s.px / d;
    // (here no wave stands a pixel high)
    let unseen = 1.0 - smooth(0.8, 1.6, 0.6 * px);
    // (as wide as that on the picture, by its area: along the water it is seen from the side)
    let size = s.want * s.down(d) / px * (1.0 + 3.0 * unseen) * (d / s.h.max(0.02 * d)).sqrt();
    least.max(size.min(d * (0.03 + 0.09 * smooth(60.0, 600.0, d))))
}

/// the rows a level keeps, each level's among those of the finer one
fn rows(wash: bool) -> [Vec<usize>; FINE] {
    if wash {
        return [(0..=WASH).collect(), [0, 1, 2].into_iter().chain((4..=70).step_by(2)).chain((71..=WASH).step_by(2)).collect(), [0, 1, 2].into_iter().chain((6..=66).step_by(6)).chain([71, 75, WASH]).collect()];
    }
    // (behind the crest, over the top, under the lip, down to the foot, on to the next: where one ends the next begins, at every level)
    let (a, b, c, d) = (BACK, BACK + TOP, BACK + TOP + UNDER, BACK + TOP + UNDER + DOWN);
    debug_assert!(d + AHEAD == ROWS);
    [(0..=ROWS).collect(),
        [0, 1].into_iter().chain((4..=a).step_by(2)).chain([a + 2, a + 4, a + 7, b, b + 2, b + 4]).chain((c..=d).step_by(2)).chain((d + 2..ROWS).step_by(2)).chain([ROWS]).collect(),
        [0, 1, 6, 12, 16, a, a + 4, b, c, c + 4, d, d + 4, d + 10, ROWS - 1, ROWS].into_iter().collect()]
}

/// the lattice along the shore both its meshes stand on, metres from the camera and the cell's width: even `EVEN` m either side in cells half as
/// wide as the sea's own, then each so much wider than the last that it ends at `reach`. A whole number of pieces each way
pub fn along(cell: f64, reach: f64) -> Vec<[f32; 2]> {
    const EVEN: f64 = 10.0;
    let c = 0.5 * cell;
    let even = (EVEN / c).round() as usize;
    let end = |g: f64, n: usize| even as f64 * c + c * g * (g.powi((n - even) as i32) - 1.0) / (g - 1.0);
    let mut n = CHUNK;
    while n <= even || end(1.037, n) < reach { n += CHUNK; }
    let (mut lo, mut hi) = (1.0001, 1.037);
    for _ in 0..60 { let m = 0.5 * (lo + hi); if end(m, n) < reach { lo = m; } else { hi = m; } }
    let mut half = vec![[0.0, c]];
    let (mut at, mut w) = (0.0, c);
    for k in 0..n { if k >= even { w *= hi; } at += w; half.push([at, w]); }
    half[1..].iter().rev().map(|p| [-p[0], p[1]]).chain(half.iter().copied()).map(|p| p.map(|v: f64| v as f32)).collect()
}

/// the boats near by and their wakes (24 Dec 2026): a piece none of them has anything to do with is drawn by a program without their part, which every
/// pixel paid for. What of the sea a boat has to do with: what lies beside her and all that lies behind her as the eye sees it
/// (src/render/gpuocean/hull.wgsl hullSide). Seen from above that is a wedge from the eye, and a piece is clear of it where it lies past
/// either of the wedge's sides, before her, or so far behind her that the eye sees it over her
#[derive(Default)]
pub struct Boats {
    /// the outward sides of each one's wedge, the way to her, from how far off to how far, which one she is
    wedges: [([f64; 2], [f64; 2], [f64; 2], f64, f64, u8); crate::hull::MOST],
    n: usize,
    /// the eye is within the reach of these (a bit each): they have to do with all of the water
    all: u8,
    eye: [f64; 2],
    /// what the wakes lie on
    wakes: [[f64; 4]; 16],
    w: usize,
}
impl Boats {
    /// `boats`: a middle (x, y, z) and a reach each (none: no more of them); `wakes`: boxes, least x and z and most (run.rs; empty: no more). In the world
    pub fn new(eye: [f64; 3], boats: &[f64], wakes: &[f64]) -> Self {
        let mut b = Boats { eye: [eye[0], eye[2]], ..Default::default() };
        for (k, h) in boats.chunks_exact(4).take(crate::hull::MOST).enumerate().take_while(|(_, h)| h[3] > 0.0) {
            let (x, z) = (h[0] - eye[0], h[2] - eye[2]);
            let d = (x * x + z * z).sqrt();
            if d <= h[3] + 0.01 { b.all |= 1 << k; continue; }
            let (u, s) = ([x / d, z / d], h[3] / d);
            let c = (1.0 - s * s).sqrt();
            // (no line that passes her higher than this is taken for one she hides, hull.wgsl `high`: a fifth of her length and 0.6 m over her middle,
            // and what she leans; to water no lower than 3 m under her)
            let over = eye[1] - h[1] - (0.6 * h[3] + 0.5);
            let far = if over > 0.5 { (d + h[3]) * (eye[1] - h[1] + 3.0) / over } else { f64::INFINITY };
            b.wedges[b.n] = ([-u[0] * s - u[1] * c, -u[1] * s + u[0] * c], [-u[0] * s + u[1] * c, -u[1] * s - u[0] * c], u, d - h[3], far, 1 << k);
            b.n += 1;
        }
        for w in wakes.chunks_exact(4).take_while(|w| w[2] > w[0]) { b.wakes[b.w].copy_from_slice(w); b.w += 1; }
        b
    }
    /// what of theirs there may be in the box from `a` to `b`: HULL, WAKE; and which of the boats, a bit each, in the order hull.wgsl has them: a pixel goes
    /// through those alone (24 Dec 2026)
    pub fn touch(&self, a: [f64; 2], b: [f64; 2]) -> (u16, u8) {
        let wake = if self.wakes[..self.w].iter().any(|t| a[0] < t[2] && b[0] > t[0] && a[1] < t[3] && b[1] > t[1]) { WAKE } else { 0 };
        let m = [0.5 * (a[0] + b[0]) - self.eye[0], 0.5 * (a[1] + b[1]) - self.eye[1]];
        let h = [0.5 * (b[0] - a[0]), 0.5 * (b[1] - a[1])];
        // how far along `n` the box's middle is, and how far it goes either way of that
        let on = |n: &[f64; 2]| (m[0] * n[0] + m[1] * n[1], h[0] * n[0].abs() + h[1] * n[1].abs());
        let which = self.wedges[..self.n].iter().fold(self.all, |which, (p, q, u, near, far, bit)| {
            let ((p, dp), (q, dq), (u, du)) = (on(p), on(q), on(u));
            if p - dp <= 0.0 && q - dq <= 0.0 && u + du >= *near && u - du <= *far { which | bit } else { which }
        });
        (wake | if which != 0 { HULL } else { 0 }, which)
    }
}
/// a piece's list has these added where a boat, or a wake, has to do with it: such pieces are drawn by themselves
const HULL: u16 = 1 << 13;
const WAKE: u16 = 1 << 14;
/// the ribbon in parts, by its rows (24 Dec 2026): under the first of these it goes over into the sea; from there up it is the sheet on the sand and
/// nothing of the open sea is in it; and above some one of them no wave stands on it either. Each part takes a program with no more than that
/// (ocean.wgsl FILM). Every level has these rows, so the parts meet with no crack
pub const CUTS: [usize; 7] = [0, 12, 24, 36, 48, 60, WASH];
/// a draw's own bits past the boats' and the wakes': the sheet; the sheet with no wave on it (programs.ts)
const SHEET: u32 = 4;
const DRY: u32 = 8;

/// first index and how many
type Run = (u32, u32);

pub struct Lod {
    cell: f64,
    pub along: Vec<[f32; 2]>,
    grid: Vec<Run>,
    shore: Vec<Run>,
    /// the ribbon's, a run for each of its parts (CUTS), one after another
    wash: Vec<Run>,
    /// the surf's mesh once more, for the rows of its lip that are torn at the edge: `shore` has the rest
    lip: Vec<Run>,
    /// all index lists one after another; taken by the page at the start
    pub index: Vec<u16>,
    /// this frame's pieces, four numbers each, the last which boats they have to do with (`Boats`, a bit each); its draws (indices, pieces, first index, 1 where a boat has to do with them and 2 where a wake has, first piece); how many of those are the surf's, the
    /// grid's, the ribbon's, the lip's; triangles in all
    pub pieces: Vec<[f32; 4]>,
    pub draws: Vec<[u32; 5]>,
    lips: Vec<[u32; 5]>,
    pub counts: [u32; 4],
    pub triangles: u32,
    /// (index list, how near: nearest first, the piece)
    picked: Vec<(u16, u16, [f32; 4])>,
    /// a row of groups of the grid's blocks, against the view
    groups: Vec<Side>,
}

/// a view's six planes as three's Frustum has them, from world to clip (column by column)
pub fn planes(m: &[f64]) -> [[f64; 4]; 6] {
    let side = |r: usize, s: f64| [m[3] + s * m[r], m[7] + s * m[4 + r], m[11] + s * m[8 + r], m[15] + s * m[12 + r]];
    [side(0, -1.0), side(0, 1.0), side(1, 1.0), side(1, -1.0), side(2, -1.0), side(2, 1.0)].map(|p| {
        let inv = 1.0 / (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt();
        p.map(|v| v * inv)
    })
}
pub fn outside(planes: &[[f64; 4]; 6], a: [f64; 3], b: [f64; 3]) -> bool {
    planes.iter().any(|p| (0..3).map(|k| p[k] * if p[k] > 0.0 { b[k] } else { a[k] }).sum::<f64>() + p[3] < 0.0)
}

/// blocks a side of a group
const GROUP: usize = 8;
/// a box against the view: every box inside it is out of the view, or in it, or it has to be asked itself. What the sums round off (coordinates of some
/// 150 km in 64 bits: under a millionth of a metre) is far within the millimetre left
#[derive(Clone, Copy, PartialEq)]
enum Side { Out, In, Across }
fn sides(planes: &[[f64; 4]; 6], a: [f64; 3], b: [f64; 3]) -> Side {
    let mut all = Side::In;
    for p in planes {
        let far = (0..3).map(|k| p[k] * if p[k] > 0.0 { b[k] } else { a[k] }).sum::<f64>() + p[3];
        if far < -1e-3 { return Side::Out; }
        let near = (0..3).map(|k| p[k] * if p[k] > 0.0 { a[k] } else { b[k] }).sum::<f64>() + p[3];
        if near < 1e-3 { all = Side::Across; }
    }
    all
}

impl Lod {
    /// `cell`: the widest cell of the grid near by, m; the shore's lattice goes `reach` m either way
    pub fn new(cell: f64, reach: f64) -> Self {
        let mut l = Lod { cell, along: along(cell, reach), grid: Vec::new(), shore: Vec::new(), wash: Vec::new(), lip: Vec::new(), index: Vec::new(), pieces: Vec::with_capacity(MOST),
            draws: Vec::with_capacity(256), lips: Vec::with_capacity(64), counts: [0; 4], triangles: 0, picked: Vec::with_capacity(MOST), groups: Vec::with_capacity(256) };
        l.lists();
        l
    }

    fn lists(&mut self) {
        let mut put = |out: &mut Vec<Run>, tris: &mut dyn Iterator<Item = [usize; 3]>| {
            let from = self.index.len();
            for t in tris { if t[0] != t[1] && t[1] != t[2] && t[0] != t[2] { self.index.extend(t.map(|v| v as u16)); } }
            out.push((from as u32, (self.index.len() - from) as u32));
        };
        // the grid: which of a block's neighbours have cells twice as wide (1: before it in z, 2: after, 4: before in x, 8: after)
        for mask in 0..16 {
            let v = |mut x: usize, mut z: usize| {
                let (ox, oz) = (x % 2 == 1, z % 2 == 1);
                if ox && ((z == 0 && mask & 1 != 0) || (z == BLOCK && mask & 2 != 0)) { x -= 1; }
                if oz && ((x == 0 && mask & 4 != 0) || (x == BLOCK && mask & 8 != 0)) { z -= 1; }
                z * (BLOCK + 1) + x
            };
            put(&mut self.grid, &mut (0..BLOCK * BLOCK).flat_map(|k| {
                let (x, z) = (k % BLOCK, k / BLOCK);
                let (a, b, c, d) = (v(x, z), v(x + 1, z), v(x, z + 1), v(x + 1, z + 1));
                [[a, c, b], [b, c, d]]
            }));
        }
        // the shore's two: rows' level, columns' level, which neighbour along the shore has coarser rows (1: before, 2: after)
        for wash in [false, true] {
            let (rows, n) = (rows(wash), if wash { WASH } else { ROWS } + 1);
            for fine in 0..FINE { for wide in 0..WIDE { for mask in 0..4 {
                let s = 1 << wide;
                let v = |c: usize, r: usize| {
                    let held = (c == 0 && mask & 1 != 0) || (c == CHUNK && mask & 2 != 0);
                    c * n + if held { let to = &rows[(fine + 1).min(FINE - 1)]; to[to.partition_point(|q| *q <= r) - 1] } else { r }
                };
                let own = &rows[fine];
                if wash {
                    // (row after row, so that any stretch of rows is one stretch of the list)
                    for part in CUTS.windows(2) {
                        put(&mut self.wash, &mut own.windows(2).filter(|r| r[0] >= part[0] && r[1] <= part[1]).flat_map(|r| (0..CHUNK / s).flat_map(|k| {
                            let c = k * s;
                            let (a, b, d, e) = (v(c, r[0]), v(c + s, r[0]), v(c, r[1]), v(c + s, r[1]));
                            [[a, b, d], [d, b, e]]
                        }).collect::<Vec<_>>()));
                    }
                    continue;
                }
                let mut part = |out: &mut Vec<Run>, torn: bool| put(out, &mut (0..CHUNK / s).flat_map(|k| own.windows(2).filter(|r| torn == (r[1] > TORN.0 && r[0] < TORN.1)).flat_map(|r| {
                    let c = k * s;
                    let (a, b, d, e) = (v(c, r[0]), v(c + s, r[0]), v(c, r[1]), v(c + s, r[1]));
                    [[a, b, d], [d, b, e]]
                }).collect::<Vec<_>>()));
                part(&mut self.shore, false);
                part(&mut self.lip, true);
            } } }
        }
    }

    /// this frame's pieces of one mesh, those of one index list together, finest first; among those the nearest first, so that what stands before
    /// other water is there before it and that is never shaded (from the beach the waves went farthest first, each painted over by the next)
    fn close(&mut self, runs: fn(&Lod) -> &Vec<Run>, which: usize) {
        self.picked.sort_unstable_by_key(|p| (p.0 as u32) << 16 | p.1 as u32);
        let first = self.pieces.len();
        self.pieces.extend(self.picked.iter().map(|p| p.2));
        if which == 2 { self.parts(first); } else { self.runs(runs, which, first); }
        // (the lip of the same pieces)
        if which == 0 { self.runs(|l| &l.lip, 3, first); }
        self.picked.clear();
    }
    fn runs(&mut self, runs: fn(&Lod) -> &Vec<Run>, which: usize, first: usize) {
        let mut k = 0;
        while k < self.picked.len() {
            let list = self.picked[k].0;
            let n = self.picked[k..].iter().take_while(|p| p.0 == list).count();
            let (at, count) = runs(self)[(list & (HULL - 1)) as usize];
            let d = [count, n as u32, at, (list >> 13) as u32, (first + k) as u32];
            if which == 3 { self.lips.push(d); } else { self.draws.push(d); }
            self.triangles += count / 3 * n as u32;
            self.counts[which] += 1;
            k += n;
        }
    }

    /// the ribbon's: the pieces of one list with as much of them free of waves, in up to three draws (their list has the part it begins at over it: `shore`)
    fn parts(&mut self, first: usize) {
        let mut k = 0;
        while k < self.picked.len() {
            let list = self.picked[k].0;
            let n = self.picked[k..].iter().take_while(|p| p.0 == list).count();
            let (at, dry) = ((list & 255) as usize * (CUTS.len() - 1), (list >> 8 & 7) as usize);
            let theirs = (list >> 13) as u32;
            // (a wake runs on up the sheet to the sand, so its bit goes with every part: 25 Dec 2026)
            for (a, b, own) in [(0, 1, theirs), (1, dry, theirs | SHEET), (dry, CUTS.len() - 1, theirs | SHEET | DRY)] {
                let count: u32 = self.wash[at + a..at + b].iter().map(|r| r.1).sum();
                if count == 0 { continue; }
                self.draws.push([count, n as u32, self.wash[at + a].0, own, (first + k) as u32]);
                self.triangles += count / 3 * n as u32;
                self.counts[2] += 1;
            }
            k += n;
        }
    }

    pub fn begin(&mut self) { self.pieces.clear(); self.draws.clear(); self.lips.clear(); self.picked.clear(); self.counts = [0; 4]; self.triangles = 0; }
    /// (the lips' draws come last)
    pub fn end(&mut self) { self.draws.append(&mut self.lips); }

    /// the grid's blocks in view, the water between `y0` and `y1`; `own`: where the local frame lies in the world. Squares round the eye, one round
    /// another, each with cells twice as wide as the one inside it, as soon as they may be. They lie still on the water: where the eye goes the squares follow by
    /// whole blocks. None where they are wholly under `cover`. How many
    pub fn open(&mut self, s: &Sight, view: &[[f64; 4]; 6], own: [f64; 2], y0: f64, y1: f64, cover: Option<&Cover>, boats: &Boats) -> usize {
        let least = self.cell / 8.0;
        let wide = |r: f64| cell_at(s, r, self.cell) / least;
        let mut level = wide(0.0).max(1.0).log2().floor() as i32;
        let eye = [s.x, s.z];
        let mut inner: Option<[[i32; 2]; 2]> = None;
        let most = MOST - 11 * 64;
        loop {
            let cell = least * (level as f64).exp2();
            let size = BLOCK as f64 * cell;
            // where cells twice as wide may begin
            let (mut a, mut b) = (0.0, FAR);
            if wide(b) < 2.0 * cell / least { a = b; }
            while b - a > 0.25 * size && a < FAR { let m = 0.5 * (a + b); if wide(m) < 2.0 * cell / least { a = m; } else { b = m; } }
            let mut to = eye.map(|e| [((e - b) / (2.0 * size)).floor() as i32, ((e + b) / (2.0 * size)).ceil() as i32]);
            // (at least a block of this level all round the square inside it)
            if let Some(p) = inner { for k in 0..2 { to[k] = [to[k][0].min((p[k][0] - 1).div_euclid(2)), to[k][1].max((p[k][1] + 2).div_euclid(2))]; } }
            let last = to[0][1] as f64 * 2.0 * size - eye[0] > 0.9 * FAR;
            let [x0, x1, z0, z1] = [2 * to[0][0], 2 * to[0][1], 2 * to[1][0], 2 * to[1][1]];
            // (GROUP blocks a side at once: where they are all out of the view, or all in it, none is asked by itself)
            let groups = ((x1 - x0) as usize).div_ceil(GROUP);
            for z in z0..z1 {
                if (z - z0) as usize % GROUP == 0 {
                    self.groups.clear();
                    for g in 0..groups {
                        let (gx, wide) = ((x0 + (g * GROUP) as i32) as f64 * size + own[0], GROUP as f64 * size);
                        let gz = z as f64 * size + own[1];
                        let mut side = sides(view, [gx - PAD, y0, gz - PAD], [gx + wide + PAD, y1, gz + wide + PAD]);
                        // (and where all of them lie under the cover none is asked either: a block's own circle lies in theirs, and no cell in it
                        // is wider than theirs may be. A millimetre more, for the last digits)
                        if side != Side::Out && cover.is_some_and(|c| {
                            let (m, half) = ([gx - own[0] + 0.5 * wide, gz - own[1] + 0.5 * wide], wide * std::f64::consts::FRAC_1_SQRT_2 + 1e-3);
                            c.all(m, half, || cell_at(s, root(m[0] - eye[0], m[1] - eye[1]) + half, self.cell))
                        }) { side = Side::Out; }
                        self.groups.push(side);
                    }
                }
                let mut x = x0;
                while x < x1 {
                    let at = (x - x0) as usize;
                    let group = self.groups[at / GROUP];
                    if group == Side::Out { x = x0 + ((at / GROUP + 1) * GROUP) as i32; continue; }
                    if let Some(p) = inner { if x >= p[0][0] && x < p[0][1] && z >= p[1][0] && z < p[1][1] { x = p[0][1]; continue; } }
                    let (ax, az) = (x as f64 * size + own[0], z as f64 * size + own[1]);
                    let hid = || cover.is_some_and(|c| {
                        let (m, half) = ([ax - own[0] + 0.5 * size, az - own[1] + 0.5 * size], size * std::f64::consts::FRAC_1_SQRT_2);
                        c.all(m, half, || cell_at(s, root(m[0] - eye[0], m[1] - eye[1]) + half, self.cell))
                    });
                    if self.picked.len() < most && (group == Side::In || !outside(view, [ax - PAD, y0, az - PAD], [ax + size + PAD, y1, az + size + PAD])) && !hid() {
                        let mask = if last { 0 } else { (z == z0) as u16 | ((z == z1 - 1) as u16) << 1 | ((x == x0) as u16) << 2 | ((x == x1 - 1) as u16) << 3 };
                        // (its rank: by the root of how far off its middle is, 9 km and more all the last)
                        let off = root(ax - own[0] + 0.5 * size - eye[0], az - own[1] + 0.5 * size - eye[1]);
                        let (theirs, which) = boats.touch([ax - PAD, az - PAD], [ax + size + PAD, az + size + PAD]);
                        self.picked.push((mask | theirs, (off.sqrt() * 690.0).min(65535.0) as u16, [(x * BLOCK as i32) as f32, (z * BLOCK as i32) as f32, cell as f32, which as f32]));
                    }
                    x += 1;
                }
            }
            if last { break; }
            inner = Some(to);
            level += 1;
        }
        let seen = self.picked.len();
        self.close(|l| &l.grid, 1);
        seen
    }

    /// the pieces in view of one of the shore's meshes. `ends`: the shore every quarter of a piece, in the local frame (place, way up the beach);
    /// `dry`: of the ribbon, from which of its parts (CUTS, 1 and up) a piece has no wave on it, by where its columns stand and how many of them a cell of it has;
    /// `strips`: from how far off the shore to how far a strip goes (m, less than 0 up the beach; none where the first is not less)
    pub fn shore(&mut self, s: &Sight, view: &[[f64; 4]; 6], origin: [f64; 2], ends: &[[f32; 4]], strips: &[[f64; 2]], y0: f64, y1: f64, wash: bool, boats: &Boats, mut dry: impl FnMut(&[[f32; 2]], usize) -> usize) {
        // how far off the shore the eye is, by the nearest of its ends: the strips are drawn from there outwards
        let near = ends.iter().map(|e| [e[0] as f64 - s.x, e[1] as f64 - s.z, e[2] as f64, e[3] as f64]).min_by(|a, b| (a[0] * a[0] + a[1] * a[1]).total_cmp(&(b[0] * b[0] + b[1] * b[1])));
        let out = near.map_or(0.0, |e| e[0] * e[2] + e[1] * e[3]);
        for (k, reach) in strips.iter().enumerate().take(STRIPS) {
            if reach[0] >= reach[1] { continue; }
            let rank = ((reach[0] - out).max(out - reach[1]).max(0.0) * 60.0).min(65535.0) as u16;
            let mut found = [(false, 0u8, 0u8, (0u16, 0u8)); 64];
            let count = ((ends.len() - 1) / 4).min(64);
            let far = reach[0].abs().max(reach[1].abs());
            for j in 0..count {
                let (mut a, mut b) = ([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]);
                for e in &ends[j * 4..=j * 4 + 4] { for out in reach { for c in 0..2 {
                    let v = e[c] as f64 - e[c + 2] as f64 * out;
                    a[c] = a[c].min(v); b[c] = b[c].max(v);
                } } }
                // (a shore that bends goes past the line between two of them, and out there by as much as the lines between them fan out: the rise of
                // the arc over its chord. A column's own place by the field is up to 8 m from its line's: ocean.wgsl railAt)
                let turn = ends[j * 4..=j * 4 + 4].windows(2).map(|e| (e[0][2] * e[1][2] + e[0][3] * e[1][3]) as f64).fold(1.0, f64::min);
                let fan = far * (1.0 - (0.5 + 0.5 * turn).max(0.0).sqrt());
                let room = PAD + 8.0 + 0.05 * root(b[0] - a[0], b[1] - a[1]) + fan;
                let (lo, hi) = ([a[0] + origin[0] - room, a[1] + origin[1] - room], [b[0] + origin[0] + room, b[1] + origin[1] + room]);
                let seen = !outside(view, [lo[0], y0, lo[1]], [hi[0], y1, hi[1]]);
                let theirs = if seen { boats.touch(lo, hi) } else { (0, 0) };
                let gap = |v: f64, a: f64, b: f64| (a - v).max(v - b).max(0.0);
                let (r, h) = (root(gap(s.x, a[0], b[0]), gap(s.z, a[1], b[1])), (s.h - 1.5).max(0.0));
                let d = (r * r + h * h).sqrt() + 0.01;
                let wide = self.along[j * CHUNK][1].max(self.along[(j + 1) * CHUNK][1]) as f64;
                let level = |size: f64, most: usize| if s.want <= 0.0 { 0 } else { (s.want * s.down(d) * d / (s.px * size) + 0.01).log2().clamp(0.0, (most - 1) as f64) as u8 };
                // (a wave's front is seen as high as it stands from anywhere, the flat wash is not)
                let low = s.h / d;
                found[j] = (seen, level(if wash { WASH_ROW * low.clamp(0.12, 1.0) } else { SURF_ROW * low.clamp(0.6, 1.0) }, FINE), level(wide, WIDE), theirs);
            }
            for j in 1..count { found[j].1 = found[j].1.min(found[j - 1].1 + 1); }
            for j in (1..count).rev() { found[j - 1].1 = found[j - 1].1.min(found[j].1 + 1); }
            for j in 0..count {
                let (seen, fine, wide, (theirs, which)) = found[j];
                if !seen { continue; }
                let mask = (j > 0 && found[j - 1].1 > fine) as usize | ((j + 1 < count && found[j + 1].1 > fine) as usize) << 1;
                let list = (fine as usize * WIDE + wide as usize) * 4 + mask + if wash { dry(&self.along[j * CHUNK..=(j + 1) * CHUNK], 1 << wide).clamp(1, CUTS.len() - 1) << 8 } else { 0 };
                self.picked.push((list as u16 | theirs, rank, [(j * CHUNK) as f32, k as f32, 0.0, which as f32]));
            }
        }
        self.close(|l| &l.shore, if wash { 2 } else { 0 });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    /// the grid as it is drawn, from the beach to the air: every edge in it is two triangles', and they cover it once
    #[test]
    fn no_cracks() {
        let all = [[0.0, 0.0, 0.0, 1.0]; 6];
        let mut l = Lod::new(0.4, 172.0);
        for (x, h, z, want) in [(0.0, 1.7, 0.0, 8.0), (37.3, 0.3, -512.9, 8.0), (-3.0, 30.0, 18.0, 12.0), (1200.0, 600.0, 70.7, 8.0), (5.0, 5000.0, 5.0, 8.0), (3.3, 1.7, 9.0, 0.0)] {
            for plain in [0.0, 1.0] {
            l.begin();
            let s = Sight { x, h, z, px: 1167.0, want, plain };
            // (a cell is never let grow and then shrink again farther off: the squares are laid by halving)
            for k in 0..3000 { let r = 1.004f64.powi(k); assert!(cell_at(&s, r * 1.004, 0.4) >= cell_at(&s, r, 0.4) - 1e-9, "{h} m up, {want} px, plain {plain}: {r} m off {} then {}", cell_at(&s, r, 0.4), cell_at(&s, r * 1.004, 0.4)); }
            assert!(l.open(&s, &all, [0.0; 2], -3.0, 3.0, None, &Boats::default()) < MOST - 11 * 64);
            l.end();
            let mut edges: HashMap<[(i64, i64); 2], i32> = HashMap::new();
            let (mut area, mut lo, mut hi) = (0i128, i64::MAX, i64::MIN);
            for d in &l.draws { for p in &l.pieces[d[4] as usize..(d[4] + d[1]) as usize] {
                let k = (p[2] / 0.05).round() as i64;
                assert!(p[2] as f64 <= cell_at(&s, ((p[0] as f64 * p[2] as f64 - x).max(x - (p[0] as f64 + 8.0) * p[2] as f64).max(0.0)).hypot((p[1] as f64 * p[2] as f64 - z).max(z - (p[1] as f64 + 8.0) * p[2] as f64).max(0.0)), 0.4) * 1.0001);
                for t in l.index[d[2] as usize..(d[2] + d[0]) as usize].chunks_exact(3) {
                    let q = [0, 1, 2].map(|i| ((p[0] as i64 + t[i] as i64 % (BLOCK as i64 + 1)) * k, (p[1] as i64 + t[i] as i64 / (BLOCK as i64 + 1)) * k));
                    let turn = (q[1].0 - q[0].0) as i128 * (q[2].1 - q[0].1) as i128 - (q[2].0 - q[0].0) as i128 * (q[1].1 - q[0].1) as i128;
                    // (nothing: the one that closes a corner between two coarser neighbours stands upright)
                    assert!(turn <= 0);
                    area -= turn;
                    for i in 0..3 { let (a, b) = (q[i], q[(i + 1) % 3]); *edges.entry(if a < b { [a, b] } else { [b, a] }).or_default() += 1; lo = lo.min(a.0).min(a.1); hi = hi.max(a.0).max(a.1); }
                }
            } }
            let out = edges.iter().filter(|(_, n)| **n == 1).count();
            assert!(edges.values().all(|n| *n <= 2));
            // (only the very outside is one triangle's)
            for (e, n) in &edges { if *n == 1 { for q in e { assert!(q.0.abs().max(q.1.abs()) as f64 * 0.05 > 0.8 * FAR, "a crack at {:?} m", (q.0 as f64 * 0.05, q.1 as f64 * 0.05)); } } }
            println!("{h} m up: {} pieces, {} triangles all round, {out} edges outside", l.pieces.len(), l.triangles);
            assert!(area > 0);
            }
        }
    }
    /// no line from the eye to a clear box passes within a boat's reach: tried on points all over the box
    #[test]
    fn clear_of_boats() {
        let mut seed = 7u32;
        let mut any = |a: f64, b: f64| { seed = seed.wrapping_mul(1664525).wrapping_add(1013904223); a + (b - a) * (seed >> 8) as f64 / 16777216.0 };
        let (mut clear, mut idle) = (0, 0);
        for _ in 0..40000 {
            let eye = [any(-50.0, 50.0), any(1.0, 60.0), any(-50.0, 50.0)];
            let h = [any(-200.0, 200.0), 0.0, any(-200.0, 200.0), any(2.0, 12.0)];
            let a = [any(-300.0, 300.0), any(-300.0, 300.0)];
            let b = [a[0] + any(1.0, 90.0), a[1] + any(1.0, 90.0)];
            let of = |p: [f64; 2]| {
                let (e, w) = ([eye[0] - h[0], eye[2] - h[2]], [p[0] - eye[0], p[1] - eye[2]]);
                let t = (-(e[0] * w[0] + e[1] * w[1]) / (w[0] * w[0] + w[1] * w[1]).max(1e-9)).clamp(0.0, 1.0);
                // (within her reach; or past it by a line that is low enough there somewhere, to water 3 m down)
                let near = (e[0] + w[0]).hypot(e[1] + w[1]) <= h[3];
                near || (t < 1.0 && (0..=40).any(|k| {
                    let t = k as f64 / 40.0;
                    (e[0] + w[0] * t).hypot(e[1] + w[1] * t) <= h[3] && eye[1] - (eye[1] + 3.0) * t <= 0.6 * h[3] + 0.5
                }))
            };
            let hit = (0..64).any(|k| of([a[0] + (b[0] - a[0]) * (k % 8) as f64 / 7.0, a[1] + (b[1] - a[1]) * (k / 8) as f64 / 7.0]));
            // (she is the third of four: the others are out of the way, or the eye is among them. Her bit is hers)
            let four = [h[0], 0.0, h[2] + 5000.0, 3.0, eye[0], 0.0, eye[2], 2.0, h[0], h[1], h[2], h[3], 9000.0, 0.0, 9000.0, 3.0];
            let (one, many) = (Boats::new(eye, &h, &[]).touch(a, b), Boats::new(eye, &four, &[]).touch(a, b));
            assert!(one.1 == (many.1 >> 2) & 1 && many.1 & 2 != 0 && (one.0 != 0) == (one.1 != 0));
            if one.0 != 0 { idle += !hit as u32; } else { clear += 1; assert!(!hit, "{eye:?} {h:?} {a:?} {b:?}"); }
        }
        assert!(clear > 20000 && idle < 6000, "{clear} clear, {idle} taken for nothing");
        let w = Boats::new([0.0; 3], &[0.0; 32], &[10.0, 10.0, 30.0, 30.0, 0.0, 0.0, 0.0, 0.0]);
        assert!(w.touch([29.0, 5.0], [40.0, 11.0]) == (WAKE, 0) && w.touch([31.0, 5.0], [40.0, 11.0]) == (0, 0));
    }
    /// the ribbon's parts are all of it, whatever part is free of waves, and lie one after another in the list
    #[test]
    fn the_ribbons_parts() {
        let l = Lod::new(0.4, 172.0);
        assert_eq!(l.wash.len(), FINE * WIDE * 4 * (CUTS.len() - 1));
        for r in rows(true) { assert!(CUTS.iter().all(|c| r.contains(c))); }
        for list in l.wash.chunks_exact(CUTS.len() - 1) { assert!(list.windows(2).all(|w| w[0].0 + w[0].1 == w[1].0) && list.iter().all(|r| r.1 > 0)); }
        let whole = |k: usize| l.wash[k * 6..k * 6 + 6].iter().map(|r| r.1).sum::<u32>();
        assert_eq!(whole(0), (WASH * CHUNK * 6) as u32);
    }
    #[test]
    fn rows_are_nested() {
        for wash in [false, true] {
            let r = rows(wash);
            let last = if wash { WASH } else { ROWS };
            for k in 0..FINE {
                assert!(r[k].windows(2).all(|w| w[0] < w[1]), "{:?}", r[k]);
                assert_eq!((r[k][0], *r[k].last().unwrap()), (0, last));
                if k > 0 { assert!(r[k].iter().all(|q| r[k - 1].contains(q)), "{:?}", r[k]); }
            }
            println!("wash {wash}: {:?} rows", r.each_ref().map(|q| q.len()));
        }
    }
    #[test]
    fn along_the_shore() {
        for cell in [0.55, 0.4, 0.28] {
            let a = along(cell, 172.0);
            println!("cell {cell}: {} columns, the last {} m wide", a.len(), a[0][1]);
            assert_eq!((a.len() - 1) % (2 * CHUNK), 0);
            assert!((a[0][0] + 172.0).abs() < 0.1 && a[a.len() / 2][0] == 0.0 && a.len() < 640);
        }
    }
    /// a jetty: two straight shores 10 m apart and the half circle that joins them, `t` m along it from a place 120 m from its tip (place, way
    /// up the beach): out there the pieces are at their longest
    fn spit(t: f64) -> [f32; 4] {
        let (t, r, quarter) = (t - 120.0, 5.0, 5.0 * std::f64::consts::FRAC_PI_2);
        let q = if t.abs() <= quarter { let (s, c) = (t / r).sin_cos(); [r * s, r * c, -s, -c] } else { let s = t.signum(); [s * r, -(t.abs() - quarter), -s, 0.0] };
        q.map(|v| v as f32)
    }
    /// round it no piece with a column in the picture is left out, and no block of the grid is taken for covered that is not
    #[test]
    fn bends() {
        let mut l = Lod::new(0.4, 172.0);
        let ends: Vec<[f32; 4]> = l.along.iter().step_by(CHUNK / 4).map(|p| spit(p[0] as f64)).collect();
        let columns: Vec<([f32; 4], usize)> = l.along.iter().enumerate().map(|(i, p)| (spit(p[0] as f64), i)).collect();
        let (strips, mut seen) = ([[80.0, 110.0], [50.0, 80.0], [10.0, 50.0]], 0);
        for k in 0..24 { for (x, z) in [(0.0, 26.0), (0.0, 70.0), (-6.0, -120.0), (-60.0, 10.0)] {
            // (a wedge of 60 degrees from the eye; the other sides let everything in)
            let turn = k as f64 * 15.0f64.to_radians();
            let side = |a: f64| { let (s, c) = (turn + a).sin_cos(); [c, 0.0, s, -(c * x + s * z)] };
            let mut view = [[0.0, 0.0, 0.0, 1.0]; 6];
            (view[0], view[1]) = (side(-1.0471975), side(1.0471975));
            l.begin();
            l.shore(&Sight { x, h: 1.7, z, px: 1167.0, want: 12.0, plain: 0.0 }, &view, [0.0; 2], &ends, &strips, -3.0, 3.0, false, &Boats::default(), |_, _| 0);
            // (`shore` lays what it picked down by its lists: a piece is its first column and its strip)
            let drawn: Vec<(usize, usize)> = l.pieces.iter().map(|p| (p[0] as usize / CHUNK, p[1] as usize)).collect();
            for (e, i) in &columns { for (s, reach) in strips.iter().enumerate() { for out in [reach[0], 0.5 * (reach[0] + reach[1]), reach[1]] {
                let p = [e[0] as f64 - e[2] as f64 * out, e[1] as f64 - e[3] as f64 * out];
                if view.iter().any(|v| v[0] * p[0] + v[2] * p[1] + v[3] < 0.0) { continue; }
                seen += 1;
                let j = i / CHUNK;
                assert!(drawn.iter().any(|d| d.1 == s && (d.0 == j || (i % CHUNK == 0 && d.0 + 1 == j))), "column {i}, {out} m out, from {x} {z} looking {k}");
            } } }
        } }
        assert!(seen > 1000);
        let near: Vec<[f32; 4]> = (-24..=24).map(|k| spit(k as f64 * 8.0 + 3.0)).collect();
        let (cover, mut under) = (Cover { at: [0.0, 0.0], r: 200.0, out: 107.0, shore: &near }, 0);
        for i in -40..40 { for j in -40..40 {
            let (m, half) = ([i as f64 * 5.0, j as f64 * 5.0], 4.5);
            if !cover.all(m, half, || 0.5) { continue; }
            under += 1;
            let off = (-1000..5000).map(|k| { let p = spit(k as f64 * 0.1); (m[0] - p[0] as f64).hypot(m[1] - p[1] as f64) }).fold(f64::INFINITY, f64::min);
            assert!(off + half < 107.0, "{m:?} is {off} m off");
        } }
        assert!(under > 200, "{under}");
    }
    /// what a frame draws of the shore's meshes, from the beach and from the air
    #[test]
    fn counts() {
        let mut l = Lod::new(0.4, 172.0);
        println!("{} indices", l.index.len());
        let all = [[0.0, 0.0, 0.0, 1.0]; 6];
        for h in [1.7, 30.0, 120.0, 600.0] { for want in [0.0, 8.0, 12.0, 16.0] {
            let s = Sight { x: 0.0, h, z: 0.0, px: 1167.0, want, plain: 1.0 };
            l.begin();
            let ends: Vec<[f32; 4]> = l.along.iter().step_by(CHUNK / 4).map(|p| [p[0], -20.0, 0.0, -1.0]).collect();
            l.shore(&s, &all, [0.0; 2], &ends, &[[80.0, 110.0], [50.0, 80.0], [30.0, 50.0], [10.0, 30.0]], -3.0, 3.0, false, &Boats::default(), |_, _| 0);
            let surf = l.triangles;
            l.open(&s, &all, [0.0; 2], -3.0, 3.0, None, &Boats::default());
            let open = l.triangles - surf;
            l.shore(&s, &all, [0.0; 2], &ends, &[[-16.0, 14.0]], -3.0, 3.0, true, &Boats::default(), |a, _| 1 + (a[0][0].abs() / 9.0) as usize % 6);
            l.end();
            println!("{h} m up, {want} px: grid {open}, four strips {surf}, ribbon {}, draws {:?}", l.triangles - open - surf, l.counts);
            assert_eq!(l.draws.len(), l.counts.iter().sum::<u32>() as usize);
            assert!(l.draws.iter().all(|d| (d[4] + d[1]) as usize <= l.pieces.len() && (d[2] + d[0]) as usize <= l.index.len()));
        } }
    }
}
