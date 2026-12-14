//! The figure's own per-vertex loops (src/human/figure.ts and levels.ts farColours), ported as they are, the same
//! answers to the bit: the base layer's marks and runs, the pants' lift a pose, the body hair's cover, the layer's
//! hide, the measures of a bake, the far level's colours and its stand-in's arrays, the eyeballs' spread, the arrays'
//! compares the channel bank and the caches make.

use crate::js::*;

/// figure.ts liftPants: each pants' triangle's (`t`, by number in `ix`) most its layer stands off the skin, along the
/// skin's normal (`l` the layer's positions, `p`, `n` the skin's)
pub fn lift_pants(t: &[u32], ix: &[u32], l: &[f32], p: &[f32], n: &[f32]) -> Vec<f32> {
    let mut out = Vec::with_capacity(t.len());
    for &k in t {
        let k = k as usize;
        let mut most = 0.0f64;
        for a in 0..3 {
            let v = ix.get(3 * k + a).map_or(usize::MAX / 8, |&x| 3 * x as usize);
            let d = (at32(l, v) - at32(p, v)) * at32(n, v) + (at32(l, v + 1) - at32(p, v + 1)) * at32(n, v + 1) + (at32(l, v + 2) - at32(p, v + 2)) * at32(n, v + 2);
            most = jmax(most, d);
        }
        out.push(most as f32);
    }
    out
}

/// a 1 at each vertex the index reaches (figure.ts buildBaseLayer's baseLayerVerts)
pub fn marks(ix: &[u32], n: usize) -> Vec<u8> {
    let mut m = vec![0u8; n];
    for &v in ix {
        put(&mut m, v as usize, 1);
    }
    m
}

/// the runs of the marked vertices (`m` non-zero) in the floats of a 3-wide attribute, gaps of 8 vertices or fewer
/// closed (figure.ts layerRunsNow, levelRunsOf): [start, count] pairs; `most` runs at most (past it: none, and the
/// answer's first is u32::MAX)
pub fn runs_marked(m: &[u8], most: usize) -> Vec<u32> {
    let mut runs = Vec::new();
    let n = m.len();
    let mut v = 0;
    while v < n {
        if m[v] == 0 {
            v += 1;
            continue;
        }
        let mut last = v;
        let mut u = v + 1;
        while u < n && u - last <= 9 {
            if m[u] != 0 {
                last = u;
            }
            u += 1;
        }
        runs.push(3 * v as u32);
        runs.push(3 * (last - v + 1) as u32);
        if runs.len() / 2 > most {
            return vec![u32::MAX];
        }
        v = last + 1;
    }
    runs
}

/// figure.ts hideLayer: the layer's index as made (`full`) with each triangle the outfit hides all round collapsed
pub fn hide_layer(full: &[u32], hid: &[u8]) -> Vec<u32> {
    let mut a = full.to_vec();
    let h = |v: u32| hid.get(v as usize).is_some_and(|&x| x != 0);
    let mut i = 0;
    while i < a.len() {
        let (x, y, z) = (a[i], a.get(i + 1).copied(), a.get(i + 2).copied());
        // (a corner past the index is undefined in the TypeScript: hid[undefined] is not hidden)
        if let (Some(y), Some(z)) = (y, z) {
            if h(x) && h(y) && h(z) {
                a[i + 1] = x;
                a[i + 2] = x;
            }
        }
        i += 3;
    }
    a
}

/// figure.ts coverBodyHair's field: the layer's (or 0s, `len` of them) with every base vertex whose every render
/// vertex the outfit hides set to 1
pub fn cover_body_hair(hid: &[u8], src: &[u32], layer: Option<&[f32]>, len: usize) -> Vec<f32> {
    let mut out = match layer {
        Some(l) => l.to_vec(),
        None => vec![0f32; len],
    };
    let mut open = vec![0u8; out.len()];
    for v in 0..hid.len().min(src.len()) {
        if hid[v] == 0 {
            put(&mut open, src[v] as usize, 1);
        }
    }
    for b in 0..out.len() {
        if open[b] == 0 {
            out[b] = 1.0;
        }
    }
    out
}

/// figure.ts measure: the height, the neck's height, the hand's place (its mean, or `hx`, 0.5 height, 0 with none),
/// the feet's spread
pub fn measure(p: &[f32]) -> [f64; 6] {
    let mut top = 0.0f64;
    let mut i = 1;
    while i < p.len() {
        top = jmax(top, p[i] as f64);
        i += 3;
    }
    let h = jmax(top, 0.3);
    const BINS: usize = 60;
    let (lo, hi) = (0.55 * h, 0.99 * h);
    let mut width = [0f32; BINS];
    let (mut hx, mut hand_n) = (0.0f64, 0u32);
    let (mut hdx, mut hdy, mut hdz) = (0.0f64, 0.0f64, 0.0f64);
    let mut max_x = 0.0f64;
    i = 0;
    while i < p.len() {
        max_x = jmax(max_x, p[i] as f64);
        i += 3;
    }
    let mut feet = 0.0f64;
    i = 0;
    while i < p.len() {
        let x = p[i] as f64;
        let y = at32(p, i + 1);
        let z = at32(p, i + 2);
        if y > lo && y < hi && x.abs() < 0.12 * h {
            let b = jmin((BINS - 1) as f64, (((y - lo) / (hi - lo)) * BINS as f64).floor());
            // (a NaN or a negative bin is a property of the TypeScript's array, not one of its floats)
            if b >= 0.0 && b == b.trunc() {
                let b = b as usize;
                width[b] = jmax(width[b] as f64, x.abs()) as f32;
            }
        }
        if x > max_x - 0.09 * h {
            hdx += x;
            hdy += y;
            hdz += z;
            hand_n += 1;
        }
        if y < 0.06 * h {
            feet = jmax(feet, x.abs());
        }
        hx = jmax(hx, x);
        i += 3;
    }
    let w = |b: usize| width[b] as f64;
    let mut head = BINS - 1;
    let mut b: i64 = BINS as i64 - 1;
    while b >= 0 {
        let bu = b as usize;
        if w(bu) >= w(head) {
            head = bu;
        } else if w(bu) < 0.9 * w(head) {
            break;
        }
        b -= 1;
    }
    let mut best = head;
    b = head as i64;
    while b >= 0 {
        let bu = b as usize;
        if w(bu) > 1.3 * w(head) {
            break;
        }
        if w(bu) > 0.0 && w(bu) < w(best) {
            best = bu;
        }
        b -= 1;
    }
    let neck = lo + ((best as f64 + 0.5) / BINS as f64) * (hi - lo);
    // (three's divideScalar: times the reciprocal)
    let hand = if hand_n > 0 {
        let r = 1.0 / hand_n as f64;
        [hdx * r, hdy * r, hdz * r]
    } else {
        [hx, 0.5 * h, 0.0]
    };
    [h, neck, hand[0], hand[1], hand[2], 2.0 * feet]
}

/// levels.ts farColours with the tones made (lin, scalpRgb: the TypeScript's, three numbers each): each render
/// vertex's colour (3 a vertex, `len` floats)
pub fn far_colours(src: &[u32], labels: &[u8], body: &[f64], face: &[f64], hair: Option<&[f64]>, len: usize) -> Vec<f32> {
    let mut out = vec![0f32; len];
    for (r, &v) in src.iter().enumerate() {
        let label = labels.get(v as usize).copied().unwrap_or(255);
        let c = if label == 1 {
            face
        } else if label == 0 && hair.is_some() {
            hair.unwrap()
        } else {
            body
        };
        for k in 0..3 {
            put(&mut out, 3 * r + k, at64(c, k) as f32);
        }
    }
    out
}
#[inline]
fn at64(a: &[f64], i: usize) -> f64 {
    a.get(i).copied().unwrap_or(f64::NAN)
}

/// figure.ts farParts' own(): an index's triangles in a stand-in's vertices (`local` each render vertex's, −1 none),
/// a collapsed one left out; None when a corner has none
pub fn far_own(src: &[u32], local: &[i32]) -> Option<Vec<u16>> {
    let mut ix = Vec::with_capacity(src.len());
    let loc = |v: u32| local.get(v as usize).copied();
    let mut i = 0;
    while i < src.len() {
        let (a, b, c) = (src[i], src.get(i + 1).copied(), src.get(i + 2).copied());
        if Some(a) == b && Some(a) == c {
            i += 3;
            continue;
        }
        let (p, q, r) = (loc(a), b.and_then(loc), c.and_then(loc));
        // (undefined < 0 is false in the TypeScript: a corner past `local` goes in as 0)
        if p.is_some_and(|x| x < 0) || q.is_some_and(|x| x < 0) || r.is_some_and(|x| x < 0) {
            return None;
        }
        for x in [p, q, r] {
            ix.push(x.unwrap_or(0) as u16);
        }
        i += 3;
    }
    Some(ix)
}
/// three floats a vertex gathered at `r`'s vertices (figure.ts farParts' colour and normal)
pub fn gather3(r: &[u32], a: &[f32]) -> Vec<f32> {
    let mut out = vec![0f32; 3 * r.len()];
    for (i, &v) in r.iter().enumerate() {
        for k in 0..3 {
            out[3 * i + k] = at32(a, 3 * v as usize + k) as f32;
        }
    }
    out
}
/// figure.ts farParts' layer: the shape's offset from the rest, its normals and its field at `r`'s vertices, in one
/// array (offset 3 a vertex, then normal 3 a vertex, then base 1 a vertex)
pub fn far_layer(r: &[u32], pa: &[f32], rest: &[f32], na: &[f32], ba: &[f32]) -> Vec<f32> {
    let n = r.len();
    let mut out = vec![0f32; 7 * n];
    for (i, &v) in r.iter().enumerate() {
        let v = v as usize;
        for k in 0..3 {
            out[3 * i + k] = (at32(pa, 3 * v + k) - at32(rest, 3 * v + k)) as f32;
            out[3 * n + 3 * i + k] = at32(na, 3 * v + k) as f32;
        }
        out[6 * n + i] = at32(ba, v) as f32;
    }
    out
}

/// figure.ts eyeSpread: the eyeball's centroid (m) and its mean distance from it (r), the drag's slopes added
pub fn eye_spread(v: &[u32], p: &[f32], su: Option<&[f32]>, sd: Option<&[f32]>, up: f64, down: f64) -> [f64; 4] {
    let n = jmax(1.0, v.len() as f64);
    let at = |o: usize| -> [f64; 3] {
        let mut x = [at32(p, o), at32(p, o + 1), at32(p, o + 2)];
        if let Some(s) = su {
            for k in 0..3 {
                x[k] += at32(s, o + k) * up;
            }
        }
        if let Some(s) = sd {
            for k in 0..3 {
                x[k] += at32(s, o + k) * down;
            }
        }
        x
    };
    let (mut x, mut y, mut z) = (0.0, 0.0, 0.0);
    for &j in v {
        let q = at(3 * j as usize);
        x += q[0];
        y += q[1];
        z += q[2];
    }
    let m = [x / n, y / n, z / n];
    let mut r = 0.0;
    for &j in v {
        let q = at(3 * j as usize);
        r += hypot3(q[0] - m[0], q[1] - m[1], q[2] - m[2]);
    }
    [r / n, m[0], m[1], m[2]]
}

/// the render vertices whose flag is `f` (figure.ts eyeCarry: 1 the left eyeball, 2 the right)
pub fn flagged(flags: &[u8], f: u8) -> Vec<u32> {
    flags.iter().enumerate().filter(|(_, &x)| x == f).map(|(i, _)| i as u32).collect()
}

/// an index's vertices, each once, in the order first met (figure.ts teethVerts: a Set's)
pub fn unique_in_order(ix: &[u32], n: usize) -> Vec<u32> {
    let mut seen = vec![false; n];
    let mut out = Vec::new();
    let mut far: Vec<u32> = Vec::new();
    for &v in ix {
        if (v as usize) < n {
            if !seen[v as usize] {
                seen[v as usize] = true;
                out.push(v);
            }
        } else if !far.contains(&v) {
            far.push(v);
            out.push(v);
        }
    }
    out
}

/// figure.ts setTopology's aSkTile: 1, 0, 0, 1 a vertex (the identity frame)
pub fn tile_identity(n: usize) -> Vec<f32> {
    let mut a = vec![0f32; 4 * n];
    for v in 0..n {
        a[4 * v] = 1.0;
        a[4 * v + 3] = 1.0;
    }
    a
}

/// figure.ts clothBody's regions: each render vertex's base vertex's label (255 none)
pub fn cloth_parts(src: &[u32], labels: &[u8], n: usize) -> Vec<u8> {
    let mut part = vec![255u8; n];
    for v in 0..n.min(src.len()) {
        if let Some(&l) = labels.get(src[v] as usize) {
            part[v] = l;
        }
    }
    part
}

/// whether every float is 0 (+0 or −0), as `a.every((x) => x === 0)`
pub fn all_zero(a: &[f32]) -> bool {
    a.iter().all(|&x| x == 0.0)
}
/// whether two float arrays are the same element for element (`===`: NaN never, −0 and +0 the same), in blocks of 64
/// with no branch inside one (the loop vectorises; the core library's slice compare is a byte loop on wasm)
pub fn same_f32(a: &[f32], b: &[f32]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let (ca, cb) = (a.chunks(64), b.chunks(64));
    for (x, y) in ca.zip(cb) {
        let mut ok = true;
        for (p, q) in x.iter().zip(y) {
            ok &= p == q;
        }
        if !ok {
            return false;
        }
    }
    true
}
/// whether two integer arrays are the same, as same_f32 (bits compared)
pub fn same_bits<T: Copy + Eq>(a: &[T], b: &[T]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    for (x, y) in a.chunks(64).zip(b.chunks(64)) {
        let mut ok = true;
        for (p, q) in x.iter().zip(y) {
            ok &= p == q;
        }
        if !ok {
            return false;
        }
    }
    true
}

/// baseLayer.ts pantsField's loop: the pants' field a base vertex, the contract's field (`f`) cut off above `top`
pub fn pants_field(f: &[f32], base: &[f32], iso: f64, top: f64, ramp: f64) -> Vec<f32> {
    let mut out = vec![0f32; f.len()];
    for v in 0..f.len() {
        out[v] = jmin(f[v] as f64, jmax(0.0, iso + (top - at32(base, 3 * v + 1)) / ramp)) as f32;
    }
    out
}
