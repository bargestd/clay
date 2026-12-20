// Which of the city's roads a look set in the editor is for (src/roads/cityLook.ts, src/gen/roadLooks.ts is the glue;
// Kobina, 18 Dec 2026: "roads should be fully customisable with the same settings everywhere"). The road packs hold
// merged surfaces, kerbs, marks and centre lines with no road's id on them, and a look is read at run time with no
// bake, so each look comes with the line of the stretch it is for and the road's half width, and what lies along that
// line takes it: a centre line in its middle, the marks on it, the kerbs at its edges, the footways past them, a median
// beside it.
//
// The looks' lines are in a grid, so a question costs the segments near it, however many roads have looks.
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

const CELL: f64 = 32.0;
/** how far past a road's edge anything asked about lies (a median's far side) */
const REACH: f64 = 14.0;
/** a run shorter than this takes the look of the one before it (m) */
const SHORT: f64 = 1.0;
/** how finely a line is asked about (m); an end between two steps is then found to 2 cm */
const STEP: f64 = 1.0;

/** what is asked about: a centre line, a mark along the road, anything on the carriageway, a kerb, a footway, a median */
pub const AXIS: u8 = 0;
pub const ALONG: u8 = 1;
pub const ON: u8 = 2;
pub const KERB: u8 = 3;
pub const WALK: u8 = 4;
pub const MEDIAN: u8 = 5;

struct Seg {
    x0: f64,
    y0: f64,
    ux: f64,
    uy: f64,
    len: f64,
    look: u32,
}

#[wasm_bindgen]
pub struct RoadLooks {
    segs: Vec<Seg>,
    hw: Vec<f64>,
    /** each look's line's ends: x, y, and the way along it there */
    ends: Vec<[f64; 4]>,
    grid: HashMap<(i32, i32), Vec<u32>>,
}

fn cell(v: f64) -> i32 {
    (v / CELL).floor() as i32
}

impl RoadLooks {
    /** `at`, for the kernels of this module (roads/) */
    pub(crate) fn code_at(&self, x: f64, y: f64, mode: u8) -> i32 {
        code(self.find(x, y, 0.0, 0.0, mode))
    }

    /** the look at (x, y) (a line's way there tx, ty, or 0, 0) and its side (0 left of its line, 1 right) */
    fn find(&self, x: f64, y: f64, tx: f64, ty: f64, mode: u8) -> Option<(u32, u32)> {
        let list = self.grid.get(&(cell(x), cell(y)))?;
        let along = match mode {
            AXIS => 0.85,
            ALONG => 0.8,
            KERB => 0.7,
            _ => 0.0,
        };
        let mut best: Option<(u32, u32)> = None;
        let mut score = f64::INFINITY;
        for &k in list {
            let s = &self.segs[k as usize];
            if along > 0.0 && (s.ux * tx + s.uy * ty).abs() < along {
                continue;
            }
            let (dx, dy) = (x - s.x0, y - s.y0);
            let u = dx * s.ux + dy * s.uy;
            if u < -0.01 || u > s.len + 0.01 {
                // (in the wedge at a bend: the corner's own distance; past the line's ends: not this road)
                if !self.bend(k, u) {
                    continue;
                }
            }
            let over = if u < 0.0 { u } else if u > s.len { u - s.len } else { 0.0 };
            let t = dy * s.ux - dx * s.uy;
            let d = (t * t + over * over).sqrt();
            let hw = self.hw[s.look as usize];
            let sc = match mode {
                AXIS if d <= (0.3 * hw).max(1.2) => d / hw,
                ALONG | ON if d <= hw + 0.4 => d / hw,
                KERB if d >= hw - 1.0 && d <= hw + 3.0 => d - hw,
                WALK if d >= hw - 0.3 && d <= hw + 8.0 => d - hw,
                MEDIAN if d >= hw - 0.3 && d <= hw + REACH => d - hw,
                _ => continue,
            };
            // (a later look lies over an earlier one)
            if sc < score - 1e-9 || (sc <= score + 1e-9 && best.map_or(true, |b| s.look >= b.0)) {
                score = sc;
                best = Some((s.look, if t >= 0.0 { 0 } else { 1 }));
            }
        }
        best
    }

    /** whether segment `k` goes on into a neighbour of its own line on the side `u` lies past */
    fn bend(&self, k: u32, u: f64) -> bool {
        let k = k as usize;
        if u < 0.0 {
            k > 0 && self.segs[k - 1].look == self.segs[k].look
        } else {
            k + 1 < self.segs.len() && self.segs[k + 1].look == self.segs[k].look
        }
    }
}

fn code(a: Option<(u32, u32)>) -> i32 {
    a.map_or(-1, |(l, s)| (l * 2 + s) as i32)
}

#[wasm_bindgen]
impl RoadLooks {
    /** `lines`: every look's line, x, y a point; `starts`: where each begins (points), and the end; `hw`: half widths */
    #[wasm_bindgen(constructor)]
    pub fn new(lines: &[f64], starts: &[u32], hw: &[f64]) -> RoadLooks {
        let mut r = RoadLooks { segs: Vec::new(), hw: hw.to_vec(), ends: Vec::new(), grid: HashMap::new() };
        for l in 0..hw.len() {
            let (a, b) = (starts[l] as usize, starts[l + 1] as usize);
            let first = r.segs.len();
            for i in a + 1..b {
                let (x0, y0, x1, y1) = (lines[2 * i - 2], lines[2 * i - 1], lines[2 * i], lines[2 * i + 1]);
                let len = (x1 - x0).hypot(y1 - y0);
                if len < 0.01 {
                    continue;
                }
                r.segs.push(Seg { x0, y0, ux: (x1 - x0) / len, uy: (y1 - y0) / len, len, look: l as u32 });
                let (k, pad) = ((r.segs.len() - 1) as u32, hw[l] + REACH);
                for ci in cell(x0.min(x1) - pad)..=cell(x0.max(x1) + pad) {
                    for cj in cell(y0.min(y1) - pad)..=cell(y0.max(y1) + pad) {
                        r.grid.entry((ci, cj)).or_default().push(k);
                    }
                }
            }
            if r.segs.len() > first {
                let (s, e) = (&r.segs[first], &r.segs[r.segs.len() - 1]);
                r.ends.push([s.x0, s.y0, s.ux, s.uy]);
                r.ends.push([e.x0 + e.ux * e.len, e.y0 + e.uy * e.len, e.ux, e.uy]);
            } else {
                r.ends.push([f64::NAN; 4]);
                r.ends.push([f64::NAN; 4]);
            }
        }
        r
    }

    /** whether any look lies near the box */
    pub fn near(&self, x0: f64, y0: f64, x1: f64, y1: f64) -> bool {
        (cell(x0)..=cell(x1)).any(|i| (cell(y0)..=cell(y1)).any(|j| self.grid.contains_key(&(i, j))))
    }

    /** the ends of the looks' lines in the box: x, y, the way along the line there, how far across it reaches, each */
    pub fn ends(&self, x0: f64, y0: f64, x1: f64, y1: f64) -> Vec<f64> {
        let mut out = Vec::new();
        for (i, e) in self.ends.iter().enumerate() {
            let pad = self.hw[i / 2] + REACH;
            if e[0] >= x0 - pad && e[0] <= x1 + pad && e[1] >= y0 - pad && e[1] <= y1 + pad {
                out.extend_from_slice(&[e[0], e[1], e[2], e[3], pad]);
            }
        }
        out
    }

    /** the look at a point: twice its number, and 1 when right of its line; -1 none */
    pub fn at(&self, x: f64, y: f64, mode: u8) -> i32 {
        code(self.find(x, y, 0.0, 0.0, mode))
    }

    /** a line as runs of one look each: from and to (metres along it) and the look as `at` gives it; empty: none of it
     *  has one */
    pub fn runs(&self, pts: &[f64], mode: u8) -> Vec<f64> {
        let mut out: Vec<f64> = Vec::new();
        let mut any = false;
        let (mut s, mut last) = (0.0, i32::MIN);
        for i in 1..pts.len() / 2 {
            let (x0, y0, x1, y1) = (pts[2 * i - 2], pts[2 * i - 1], pts[2 * i], pts[2 * i + 1]);
            let len = (x1 - x0).hypot(y1 - y0);
            if len < 1e-6 {
                continue;
            }
            let (ux, uy) = ((x1 - x0) / len, (y1 - y0) / len);
            let ask = |d: f64| code(self.find(x0 + ux * d, y0 + uy * d, ux, uy, mode));
            let n = (len / STEP).ceil().max(1.0) as usize;
            let mut prev = 0.0;
            for k in 0..n {
                let d = (k as f64 + 0.5) * len / n as f64;
                let c = ask(d);
                if c != last {
                    // (where between the last step and this it changed)
                    let (mut a, mut b) = (prev, d);
                    if last != i32::MIN {
                        while b - a > 0.02 {
                            let m = (a + b) / 2.0;
                            if ask(m) == c { b = m } else { a = m }
                        }
                    } else {
                        b = 0.0;
                    }
                    let at = s + b;
                    if let Some(e) = out.len().checked_sub(2) {
                        out[e] = at;
                    }
                    out.extend_from_slice(&[at, at, c as f64]);
                    any |= c >= 0;
                    last = c;
                }
                prev = d;
            }
            s += len;
        }
        if !any {
            return Vec::new();
        }
        let e = out.len() - 2;
        out[e] = s;
        // short runs go to the one before (the first to the one after), runs of one look are one
        let mut tidy: Vec<f64> = Vec::with_capacity(out.len());
        for r in out.chunks_exact(3) {
            let n = tidy.len();
            if n > 0 && (r[1] - r[0] < SHORT || tidy[n - 1] == r[2]) {
                tidy[n - 2] = r[1];
            } else if n > 0 && tidy[n - 2] - tidy[n - 3] < SHORT {
                tidy[n - 2] = r[1];
                tidy[n - 1] = r[2];
            } else {
                tidy.extend_from_slice(r);
            }
        }
        tidy
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn one() -> RoadLooks {
        // a road east from 0 to 100, 8 m wide; another north from (200, 0)
        RoadLooks::new(&[0.0, 0.0, 50.0, 0.0, 100.0, 0.0, 200.0, 0.0, 200.0, 60.0], &[0, 3, 5], &[4.0, 3.0])
    }
    #[test]
    fn an_axis_is_split_at_the_looks_ends() {
        let r = one().runs(&[-30.0, 0.1, 130.0, 0.1], AXIS);
        assert_eq!(r.len(), 9);
        assert_eq!((r[2], r[5], r[8]), (-1.0, 0.0, -1.0));
        assert!((r[1] - 30.0).abs() < 0.05 && (r[4] - 130.0).abs() < 0.05 && (r[7] - 160.0).abs() < 1e-6);
    }
    #[test]
    fn a_crossing_road_and_the_next_carriageway_keep_theirs() {
        let l = one();
        assert!(l.runs(&[50.0, -30.0, 50.0, 30.0], AXIS).is_empty());
        assert!(l.runs(&[0.0, 9.0, 100.0, 9.0], AXIS).is_empty());
        assert!(l.runs(&[50.0, -3.0, 50.0, 3.0], ALONG).is_empty());
    }
    #[test]
    fn kerbs_know_their_side() {
        let l = one();
        assert_eq!(l.runs(&[0.0, 4.1, 100.0, 4.1], KERB)[2], 0.0);
        assert_eq!(l.runs(&[100.0, -4.1, 0.0, -4.1], KERB)[2], 1.0);
        assert_eq!(l.at(50.0, 5.5, WALK), 0);
        assert_eq!(l.at(50.0, -5.5, WALK), 1);
        assert_eq!(l.at(197.0 - 1.0, 30.0, WALK), 2);
        assert_eq!(l.at(50.0, 2.0, ON), 0);
        assert_eq!(l.at(150.0, 0.0, ON), -1);
    }
    #[test]
    fn near_and_ends() {
        let l = one();
        assert!(l.near(90.0, -5.0, 95.0, 5.0) && !l.near(900.0, 900.0, 950.0, 950.0));
        assert_eq!(l.ends(-10.0, -10.0, 10.0, 10.0).len(), 5);
    }
}
