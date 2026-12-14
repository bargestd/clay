//! The cards' rest on the body and on the clothes worn over it, bit for bit with src/human/hair/fit.ts: restBox,
//! ClothesShell (of, its grid, height: Möller and Trumbore along a ray, the outermost kept), clothesOver, restCards.
//! f64 in the TypeScript's order; f32 where it stores into a Float32Array (the shell's triangles, the vertices'
//! normals summed, the clothes' heights, the cards' places); JavaScript's Math.min/max.
//!
//! The grid is the TypeScript's Map by its own cell key (`cell_key`), each cell's triangles in the order they were
//! pushed; a ray's cells are walked in its order, a triangle tried once a ray. Its answer is the largest distance in
//! range, so the order of the tries changes nothing but which of +0 and −0 is kept (the same either way once read).
use crate::js::{hypot3, max, min};
use crate::skin::{tri_normal, Bound, Keys};

/// fit.ts REST_FREE, CLOTH_GAP, CLOTH_REACH, CLOTH_UNDER, SHELL_CELL
const REST_FREE: f64 = 0.006;
const CLOTH_GAP: f64 = 0.003;
const CLOTH_REACH: f64 = 0.08;
const CLOTH_UNDER: f64 = 0.004;
const SHELL_CELL: f64 = 0.04;

#[inline(always)]
fn rd(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}

/// fit.ts cellKey (cells within ±1000 of the origin)
#[inline(always)]
fn cell_key(x: i64, y: i64, z: i64) -> i64 {
    ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024)
}
/// Math.floor(v / SHELL_CELL) as a cell, None where it is not a finite number (no key the map holds)
#[inline(always)]
fn cell_of(v: f64) -> Option<i64> {
    let c = (v / SHELL_CELL).floor();
    if c.is_finite() {
        Some(c as i64)
    } else {
        None
    }
}

/// a garment the hair can lie on (fit.ts ShellGarment, its category already found to be one: UNDER_HAIR): its render
/// places and triangles at rest, its tucked triangles (packed bits), how far it is drawn standing off where it was
/// fitted (m: ShellGarment.push)
pub struct Garment {
    pub positions: Vec<f32>,
    pub index: Vec<u32>,
    pub tucked: Option<Vec<u32>>,
    pub push: f64,
}

/// fit.ts ClothesShell
pub struct Shell {
    tri: Vec<f32>,
    /// each triangle's garment's push; None: none pushed
    push: Option<Vec<f64>>,
    keys: Keys,
    start: Vec<u32>,
    list: Vec<u32>,
    stamp: Vec<u32>,
    mark: u32,
    pub triangles: usize,
}

impl Shell {
    /// ClothesShell.of: the shell of `garments` within `bx` ([min x, y, z, max x, y, z]), or None when none covers it
    pub fn of(garments: &[Garment], bx: Option<&[f64; 6]>) -> Option<Shell> {
        let mut out: Vec<f32> = Vec::new();
        let mut push: Vec<f64> = Vec::new();
        let mut pushed = false;
        for g in garments {
            let (p, ix) = (&g.positions[..], &g.index[..]);
            if g.push != 0.0 {
                pushed = true;
            }
            // (I.length / 3 triangles, the last partial one's missing corners undefined)
            let nt = ix.len().div_ceil(3);
            for t in 0..nt {
                if let Some(tk) = &g.tucked {
                    if (tk.get(t >> 5).copied().unwrap_or(0) >> (t & 31)) & 1 != 0 {
                        continue;
                    }
                }
                let corner = |q: usize| ix.get(t * 3 + q).map(|&i| i as usize * 3);
                let (a, b, c) = (corner(0), corner(1), corner(2));
                let at = |v: Option<usize>, k: usize| v.map_or(f64::NAN, |v| rd(p, v + k));
                if let Some(bx) = bx {
                    let mut off = false;
                    for k in 0..3 {
                        if off {
                            break;
                        }
                        let (x, y, z) = (at(a, k), at(b, k), at(c, k));
                        let (mn, mx) = (min(min(x, y), z), max(max(x, y), z));
                        off = mx < bx[k] || mn > bx[k + 3];
                    }
                    if off {
                        continue;
                    }
                }
                for v in [a, b, c] {
                    for k in 0..3 {
                        out.push(at(v, k) as f32);
                    }
                }
                push.push(g.push);
            }
        }
        if out.is_empty() {
            None
        } else {
            Some(Shell::new(out, if pushed { Some(push) } else { None }))
        }
    }

    fn new(tri: Vec<f32>, push: Option<Vec<f64>>) -> Shell {
        let triangles = tri.len() / 9;
        // (each triangle's cells; None: a corner not a finite number, the TypeScript's loops run none)
        let boxes = |t: usize| -> Option<([i64; 3], [i64; 3])> {
            let o = t * 9;
            let mut lo = [0i64; 3];
            let mut hi = [0i64; 3];
            for k in 0..3 {
                let (x, y, z) = (tri[o + k] as f64, tri[o + 3 + k] as f64, tri[o + 6 + k] as f64);
                lo[k] = cell_of(min(min(x, y), z))?;
                hi[k] = cell_of(max(max(x, y), z))?;
            }
            Some((lo, hi))
        };
        let mut keys = Keys::new(256);
        let mut count: Vec<u32> = Vec::new();
        for t in 0..triangles {
            let Some((lo, hi)) = boxes(t) else { continue };
            for x in lo[0]..=hi[0] {
                for y in lo[1]..=hi[1] {
                    for z in lo[2]..=hi[2] {
                        if keys.keys.len() < (count.len() + 1) * 2 {
                            keys.grow();
                        }
                        let (c, new) = keys.get_or_insert(cell_key(x, y, z), count.len() as u32);
                        if new {
                            count.push(0);
                        }
                        count[c as usize] += 1;
                    }
                }
            }
        }
        let cells = count.len();
        let mut start = vec![0u32; cells + 1];
        for c in 0..cells {
            start[c + 1] = start[c] + count[c];
        }
        let mut fill: Vec<u32> = start[..cells].to_vec();
        let mut list = vec![0u32; start[cells] as usize];
        for t in 0..triangles {
            let Some((lo, hi)) = boxes(t) else { continue };
            for x in lo[0]..=hi[0] {
                for y in lo[1]..=hi[1] {
                    for z in lo[2]..=hi[2] {
                        let c = keys.get(cell_key(x, y, z)).unwrap() as usize;
                        list[fill[c] as usize] = t as u32;
                        fill[c] += 1;
                    }
                }
            }
        }
        Shell { tri, push, keys, start, list, stamp: vec![0; triangles], mark: 0, triangles }
    }

    /// ClothesShell.height: the outermost of the clothes along the ray from `p` along `n` (unit), as its distance where
    /// it is drawn (its garment's push past where the ray meets it in [lo, hi]); −∞ where the ray meets none
    pub fn height(&mut self, p: &[f64; 3], n: &[f64; 3], lo: f64, hi: f64) -> f64 {
        self.mark = self.mark.wrapping_add(1);
        if self.mark == u32::MAX {
            self.stamp.fill(0);
            self.mark = 1;
        }
        let mark = self.mark;
        let tt = &self.tri[..];
        let mut best = f64::NEG_INFINITY;
        let mut last: Option<i64> = None;
        let steps = ((hi - lo) / (SHELL_CELL * 0.5)).ceil();
        let ns = steps as i64;
        let mut s = 0i64;
        while s <= ns {
            let d = lo + ((hi - lo) * s as f64) / steps;
            s += 1;
            let key = match (cell_of(p[0] + n[0] * d), cell_of(p[1] + n[1] * d), cell_of(p[2] + n[2] * d)) {
                (Some(x), Some(y), Some(z)) => Some(cell_key(x, y, z)),
                _ => None,
            };
            // (a key that is not a number is never the last one, and the map has none)
            let Some(key) = key else {
                last = None;
                continue;
            };
            if last == Some(key) {
                continue;
            }
            last = Some(key);
            let Some(c) = self.keys.get(key) else { continue };
            let c = c as usize;
            for &t in &self.list[self.start[c] as usize..self.start[c + 1] as usize] {
                let t = t as usize;
                if self.stamp[t] == mark {
                    continue;
                }
                self.stamp[t] = mark;
                // (Möller and Trumbore, both sides)
                let o = t * 9;
                let tr = |i: usize| tt[o + i] as f64;
                let (e1x, e1y, e1z) = (tr(3) - tr(0), tr(4) - tr(1), tr(5) - tr(2));
                let (e2x, e2y, e2z) = (tr(6) - tr(0), tr(7) - tr(1), tr(8) - tr(2));
                let (px, py, pz) = (n[1] * e2z - n[2] * e2y, n[2] * e2x - n[0] * e2z, n[0] * e2y - n[1] * e2x);
                let det = e1x * px + e1y * py + e1z * pz;
                if det.abs() < 1e-14 {
                    continue;
                }
                let inv = 1.0 / det;
                let (tx, ty, tz) = (p[0] - tr(0), p[1] - tr(1), p[2] - tr(2));
                let u = (tx * px + ty * py + tz * pz) * inv;
                if u < 0.0 || u > 1.0 {
                    continue;
                }
                let (qx, qy, qz) = (ty * e1z - tz * e1y, tz * e1x - tx * e1z, tx * e1y - ty * e1x);
                let w = (n[0] * qx + n[1] * qy + n[2] * qz) * inv;
                if w < 0.0 || u + w > 1.0 {
                    continue;
                }
                let d2 = (e2x * qx + e2y * qy + e2z * qz) * inv;
                // (drawn its garment's push further out)
                let h = match &self.push {
                    Some(pu) => d2 + pu[t],
                    None => d2,
                };
                if d2 >= lo && d2 <= hi && h > best {
                    best = h;
                }
            }
        }
        best
    }
}

/// fit.ts restBox: the box round where the cards rest (their rest vertices' skin), CLOTH_REACH out, or None
pub fn rest_box(bind: &Bound, cpos: &[f32]) -> Option<[f64; 6]> {
    let mut bx = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    for i in 0..bind.count {
        if !(bind.lift[i] as f64 > -0.002) {
            continue;
        }
        let (a, b, c) = (bind.tri[i * 3] as usize, bind.tri[i * 3 + 1] as usize, bind.tri[i * 3 + 2] as usize);
        let (wa, wb, wc) = (bind.bary[i * 3] as f64, bind.bary[i * 3 + 1] as f64, bind.bary[i * 3 + 2] as f64);
        for k in 0..3 {
            let x = wa * rd(cpos, a * 3 + k) + wb * rd(cpos, b * 3 + k) + wc * rd(cpos, c * 3 + k);
            if x < bx[k] {
                bx[k] = x;
            }
            if x > bx[k + 3] {
                bx[k + 3] = x;
            }
        }
    }
    if !(bx[0] <= bx[3]) {
        return None;
    }
    for k in 0..3 {
        bx[k] -= CLOTH_REACH;
        bx[k + 3] += CLOTH_REACH;
    }
    Some(bx)
}

/// fit.ts clothesOver: how far the clothes stand off the skin at each base vertex under the cards' rest (−∞: none
/// there), into `out` (nv); `vn` scratch
fn clothes_over(bind: &Bound, cpos: &[f32], shell: &mut Shell, vn: &mut Vec<f32>, out: &mut Vec<f32>) {
    let nv = cpos.len() / 3;
    vn.clear();
    vn.resize(nv * 3, 0.0);
    let mut nn = [0.0f64; 3];
    for i in 0..bind.count {
        if !(bind.lift[i] as f64 > -0.002) {
            continue;
        }
        let (a, b, c) = (bind.tri[i * 3] as usize, bind.tri[i * 3 + 1] as usize, bind.tri[i * 3 + 2] as usize);
        tri_normal(cpos, a, b, c, &mut nn);
        for v in [a, b, c] {
            for k in 0..3 {
                if let Some(x) = vn.get_mut(v * 3 + k) {
                    *x = (*x as f64 + nn[k]) as f32;
                }
            }
        }
    }
    out.clear();
    out.resize(nv, f32::NEG_INFINITY);
    let mut p = [0.0f64; 3];
    let mut d = [0.0f64; 3];
    for v in 0..nv {
        let (x, y, z) = (vn[v * 3] as f64, vn[v * 3 + 1] as f64, vn[v * 3 + 2] as f64);
        let l = hypot3(x, y, z);
        if !(l > 0.0) {
            continue;
        }
        for k in 0..3 {
            p[k] = cpos[v * 3 + k] as f64;
            d[k] = vn[v * 3 + k] as f64 / l;
        }
        out[v] = shell.height(&p, &d, -CLOTH_UNDER, CLOTH_REACH) as f32;
    }
}

/// scratch kept between placings (clothesOver's)
#[derive(Default)]
pub struct RestScratch {
    vn: Vec<f32>,
    over: Vec<f32>,
}

/// fit.ts restCards: after the warp, a card vertex the warp left lower over its triangle than it was on the hair's
/// head pushed back out along the triangle's normal, onto the clothes' outermost surface with a shell; how many
pub fn rest_cards(vertex: &[u32], bind: &Bound, cpos: &[f32], out_pos: &mut [f32], shell: Option<&mut Shell>, sc: &mut RestScratch) -> u32 {
    let over = match shell {
        Some(sh) => {
            clothes_over(bind, cpos, sh, &mut sc.vn, &mut sc.over);
            Some(&sc.over[..])
        }
        None => None,
    };
    let mut nn = [0.0f64; 3];
    let mut sp = [0.0f64; 3];
    let mut pushed = 0u32;
    for i in 0..vertex.len() {
        let lift = rd(&bind.lift, i);
        if !(lift > -0.002) {
            continue;
        }
        let (a, b, c) = (bind.tri[i * 3] as usize, bind.tri[i * 3 + 1] as usize, bind.tri[i * 3 + 2] as usize);
        let (wa, wb, wc) = (bind.bary[i * 3] as f64, bind.bary[i * 3 + 1] as f64, bind.bary[i * 3 + 2] as f64);
        tri_normal(cpos, a, b, c, &mut nn);
        let v = vertex[i] as usize * 3;
        let mut h = 0.0f64;
        for k in 0..3 {
            sp[k] = wa * rd(cpos, a * 3 + k) + wb * rd(cpos, b * 3 + k) + wc * rd(cpos, c * 3 + k);
            h += (rd(out_pos, v + k) - sp[k]) * nn[k];
        }
        let mut want = min(lift, REST_FREE);
        if let Some(over) = over {
            let (ha, hb, hc) = (rd(over, a), rd(over, b), rd(over, c));
            let ninf = f64::NEG_INFINITY;
            if ha > ninf || hb > ninf || hc > ninf {
                let t = wa * max(0.0, ha) + wb * max(0.0, hb) + wc * max(0.0, hc);
                want = max(want, t + CLOTH_GAP);
            }
        }
        if h >= want - 0.0002 {
            continue;
        }
        for k in 0..3 {
            if let Some(x) = out_pos.get_mut(v + k) {
                *x = (*x as f64 + (want - h) * nn[k]) as f32;
            }
        }
        pushed += 1;
    }
    pushed
}
