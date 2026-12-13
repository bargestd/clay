//! The base layer's form: src/human/layerForm.ts (buildLayer, layerTris, pantsHits, pantsCover, maskTris, hiddenVerts,
//! fillCover, hideAtLevel, levelLayer, makeForm) and src/human/baseLayer.ts's (fieldAt, baseLayerIndices, rayHits,
//! hemField), ported as they are, the same answers to the bit. Plain functions on slices, used by the exports in
//! lib.rs: a switch of a crowd's person's level made in its body worker (makeForm, one call), and the figure's own on
//! the page (each piece on its own).
//!
//! The TypeScript's traps kept: its sums and products in f64 in its order, f32 only where it stores into a
//! Float32Array; Math.min and Math.max over a NaN; an index past an array read as undefined (NaN here, `at32`), a write
//! past one dropped (`put`); a Map's lists in the order pushed (the hits' minima do not depend on it, but kept anyway).

use crate::js::*;

/// fieldAt: a field over the base vertices (`f`) a render vertex (`src` each one's base vertex; 0 for the parts')
pub fn field_at(src: &[u32], f: &[f32], vertices: usize) -> Vec<f32> {
    let mut out = vec![0f32; vertices];
    for r in 0..vertices.min(src.len()) {
        out[r] = at32(f, src[r] as usize) as f32;
    }
    out
}

/// the field at the three corners of the triangle at `t` (NaN past either array)
#[inline(always)]
fn corners(field: &[f32], ix: &[u32], t: usize) -> (f64, f64, f64) {
    (at_ix(field, ix, t), at_ix(field, ix, t + 1), at_ix(field, ix, t + 2))
}

/// layerTris: the body's triangles (of its first `body_tris` indices) the field reaches, by number
pub fn layer_tris(field: &[f32], ix: &[u32], body_tris: usize, iso: f64) -> Vec<u32> {
    let mut tris = Vec::new();
    let mut t = 0;
    while t < body_tris {
        let (a, b, c) = corners(field, ix, t);
        if jmax3(a, b, c) > iso {
            tris.push((t / 3) as u32);
        }
        t += 3;
    }
    tris
}

/// baseLayerIndices: the layer's triangles, the skin's index with those wholly under it emptied, the vertices left
/// exposed
pub fn base_layer_indices(index: &[u32], body_tris: usize, field: &[f32], iso: f64, inside: f64) -> (Vec<u32>, Vec<u32>, Vec<u8>) {
    let mut layer = Vec::new();
    let mut skin = index.to_vec();
    let mut exposed = vec![0u8; field.len()];
    let lo = iso - 0.05;
    let mut t = 0;
    while t < body_tris {
        let (a, b, c) = corners(field, index, t);
        if jmax3(a, b, c) > lo {
            // (an index past the end pushes undefined in the TypeScript, 0 in the Uint32Array it becomes)
            for k in 0..3 {
                layer.push(index.get(t + k).copied().unwrap_or(0));
            }
        }
        if jmin3(a, b, c) > inside {
            if let Some(&s0) = skin.get(t) {
                put(&mut skin, t + 1, s0);
                put(&mut skin, t + 2, s0);
            }
        } else {
            for k in 0..3 {
                if let Some(&v) = index.get(t + k) {
                    put(&mut exposed, v as usize, 1);
                }
            }
        }
        t += 3;
    }
    (layer, skin, exposed)
}

/// LayerBuilt
pub struct Built {
    pub field: Vec<f32>,
    pub base_tris: Vec<u32>,
    pub layer: Vec<u32>,
    pub skin: Vec<u32>,
    pub exposed: Vec<u8>,
}
/// buildLayer
pub fn build_layer(src: &[u32], base: &[f32], vertices: usize, ix: &[u32], body_tris: usize, iso: f64, cut: Option<&[u8]>) -> Built {
    let mut field = field_at(src, base, vertices);
    let base_tris = layer_tris(&field, ix, body_tris, iso);
    if let Some(cut) = cut {
        for v in 0..cut.len().min(field.len()) {
            if cut[v] != 0 {
                field[v] = 0.0;
            }
        }
    }
    let (layer, skin, exposed) = base_layer_indices(ix, body_tris, &field, iso, 0.7);
    Built { field, base_tris, layer, skin, exposed }
}

/// a mesh for the rays: its positions and triangles
pub struct Mesh<'a> {
    pub positions: &'a [f32],
    pub index: &'a [u32],
}

/// Möller–Trumbore either side (rayHits' `along`): the hit's distance along the ray, or Infinity
#[inline(always)]
fn along(o: &[f64; 3], d: &[f64; 3], p: &[f32], a: usize, b: usize, c: usize) -> f64 {
    let g = |i: usize| at32(p, i);
    let e1 = [g(b) - g(a), g(b + 1) - g(a + 1), g(b + 2) - g(a + 2)];
    let e2 = [g(c) - g(a), g(c + 1) - g(a + 1), g(c + 2) - g(a + 2)];
    let h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    let det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if det.abs() < 1e-12 {
        return f64::INFINITY;
    }
    let s = [o[0] - g(a), o[1] - g(a + 1), o[2] - g(a + 2)];
    let u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if u < 0.0 || u > 1.0 {
        return f64::INFINITY;
    }
    let q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    let v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if v < 0.0 || u + v > 1.0 {
        return f64::INFINITY;
    }
    let t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if t > 0.0 {
        t
    } else {
        f64::INFINITY
    }
}

/// a grid cell's key from its three cell numbers (whole, or NaN), as rayHits' and hemField's: offset into 10 bits each
#[inline(always)]
fn cell_key(i: f64, j: f64, k: f64) -> u64 {
    fkey(((i + 512.0) * 1024.0 + (j + 512.0)) * 1024.0 + (k + 512.0))
}

/// rayHits: how far each point's ray out along its normal goes to meet one of the meshes (Infinity: not within
/// `reach`), the meshes' triangles in a grid of `cell`, the ray walked a half cell at a time
pub fn ray_hits(pts: &[f32], nrm: &[f32], meshes: &[Mesh], reach: f64, cell: f64) -> Vec<f32> {
    // (the grid: each cell's (mesh, triangle) in the order put in)
    let mut tris = 0;
    for m in meshes {
        tris += m.index.len() / 3 + 1;
    }
    let mut grid = Buckets::new(4 * tris);
    let mut pairs: Vec<(u32, u32)> = Vec::with_capacity(tris);
    for (mi, m) in meshes.iter().enumerate() {
        let (p, ti) = (m.positions, m.index);
        let mut t = 0;
        while t < ti.len() {
            let corner = |k: usize| ti.get(t + k).map_or(f64::NAN, |&x| 3.0 * x as f64);
            let (a, b, c) = (corner(0), corner(1), corner(2));
            let rd = |base: f64, k: usize| if base.is_nan() { f64::NAN } else { at32(p, base as usize + k) };
            let mut lo = [0f64; 3];
            let mut hi = [0f64; 3];
            for k in 0..3 {
                let (x, y, z) = (rd(a, k), rd(b, k), rd(c, k));
                lo[k] = (jmin3(x, y, z) / cell).floor();
                hi[k] = (jmax3(x, y, z) / cell).floor();
            }
            let pair = pairs.len() as u32;
            pairs.push((mi as u32, t as u32));
            let mut i = lo[0];
            while i <= hi[0] {
                let mut j = lo[1];
                while j <= hi[1] {
                    let mut k = lo[2];
                    while k <= hi[2] {
                        grid.push(cell_key(i, j, k), pair);
                        k += 1.0;
                    }
                    j += 1.0;
                }
                i += 1.0;
            }
            t += 3;
        }
    }
    grid.seal();
    let mut out = vec![0f32; pts.len() / 3];
    let mut tried: Vec<u64> = Vec::with_capacity(32);
    let step = cell / 2.0;
    let mut p = 0;
    while p < pts.len() {
        let o = [at32(pts, p), at32(pts, p + 1), at32(pts, p + 2)];
        let d = [at32(nrm, p), at32(nrm, p + 1), at32(nrm, p + 2)];
        tried.clear();
        // (the nearest in the first cell out that has one: a nearer hit a cell further out is not looked for)
        let mut hit = f64::INFINITY;
        let mut s = 0.0f64;
        while s <= reach + 1e-9 && hit == f64::INFINITY {
            let id = cell_key(((o[0] + d[0] * s) / cell).floor(), ((o[1] + d[1] * s) / cell).floor(), ((o[2] + d[2] * s) / cell).floor());
            if !tried.contains(&id) {
                tried.push(id);
                for &q in grid.list(id) {
                    let (mi, t) = pairs[q as usize];
                    let m = &meshes[mi as usize];
                    let t = t as usize;
                    let ix = |k: usize| 3 * m.index.get(t + k).copied().unwrap_or(u32::MAX / 4) as usize;
                    let h = along(&o, &d, m.positions, ix(0), ix(1), ix(2));
                    if h <= reach && h < hit {
                        hit = h;
                    }
                }
            }
            s += step;
        }
        out[p / 3] = hit as f32;
        p += 3;
    }
    out
}

/// pantsHits: how far out from the skin at rest each of the pants' triangles (`t`) meets the garments
pub fn pants_hits(cover: &[Mesh], t: &[u32], pos: &[f32], nrm_in: &[f32], ix: &[u32]) -> Vec<f32> {
    let mut pts = vec![0f32; 3 * t.len()];
    let mut nrm = vec![0f32; 3 * t.len()];
    let iv = |i: usize| ix.get(i).map_or(usize::MAX / 8, |&x| 3 * x as usize);
    for (i, &k) in t.iter().enumerate() {
        let k = k as usize;
        for a in 0..3 {
            let (v0, v1, v2) = (iv(3 * k), iv(3 * k + 1), iv(3 * k + 2));
            pts[3 * i + a] = ((at32(pos, v0 + a) + at32(pos, v1 + a) + at32(pos, v2 + a)) / 3.0) as f32;
            nrm[3 * i + a] = (at32(nrm_in, v0 + a) + at32(nrm_in, v1 + a) + at32(nrm_in, v2 + a)) as f32;
        }
        let l = len_or1(nrm[3 * i] as f64, nrm[3 * i + 1] as f64, nrm[3 * i + 2] as f64);
        for a in 0..3 {
            nrm[3 * i + a] = (nrm[3 * i + a] as f64 / l) as f32;
        }
    }
    ray_hits(&pts, &nrm, cover, 0.12, 0.02)
}

/// a garment's cloth nearer the skin than the pants' own surface there and this (m): layerForm.ts PANTS_NEAR
pub const PANTS_NEAR: f64 = 0.003;

/// pantsCover: the pants hidden all round, or the render vertices cut away (None: none)
pub fn pants_cover(hits: &[f32], t: &[u32], ix: &[u32], pos: &[f32], trim: bool, lift: Option<&[f32]>) -> (bool, Option<Vec<u8>>) {
    let n = hits.iter().filter(|&&h| (h as f64) < f64::INFINITY).count();
    let hidden = n as f64 >= 0.99 * hits.len() as f64;
    if hidden {
        return (true, None);
    }
    let y = |k: usize| -> f64 {
        let c = |i: usize| ix.get(i).map_or(f64::NAN, |&v| at32(pos, 3 * v as usize + 1));
        (c(3 * k) + c(3 * k + 1) + c(3 * k + 2)) / 3.0
    };
    let mut lo = f64::INFINITY;
    let mut hi = f64::NEG_INFINITY;
    for &k in t {
        let h = y(k as usize);
        lo = jmin(lo, h);
        hi = jmax(hi, h);
    }
    let mid = (lo + hi) / 2.0;
    let n3 = pos.len() / 3;
    let mut shows = vec![0u8; n3];
    let hit = |i: usize| at32(hits, i);
    let corner = |k: usize, a: usize| ix.get(3 * k + a).map(|&v| v as usize);
    for (i, &k) in t.iter().enumerate() {
        let k = k as usize;
        if hit(i) == f64::INFINITY && !(trim && y(k) < mid) {
            for a in 0..3 {
                if let Some(v) = corner(k, a) {
                    put(&mut shows, v, 1);
                }
            }
        }
    }
    let by = shows.clone();
    let on = |v: Option<usize>| v.is_some_and(|v| by.get(v).is_some_and(|&x| x != 0));
    for &k in t {
        let k = k as usize;
        if on(corner(k, 0)) || on(corner(k, 1)) || on(corner(k, 2)) {
            for a in 0..3 {
                if let Some(v) = corner(k, a) {
                    put(&mut shows, v, 1);
                }
            }
        }
    }
    let mut cut: Option<Vec<u8>> = None;
    for (i, &k) in t.iter().enumerate() {
        let k = k as usize;
        let below = trim && hit(i) == f64::INFINITY && y(k) < mid;
        let l = match lift {
            Some(l) => match l.get(i) {
                Some(&x) => x as f64,
                None => 0.006,
            },
            None => 0.006,
        };
        let near = hit(i) < l + PANTS_NEAR;
        if !below && !near {
            continue;
        }
        let c = cut.get_or_insert_with(|| vec![0u8; n3]);
        for a in 0..3 {
            if let Some(v) = corner(k, a) {
                let shown = shows.get(v).is_some_and(|&x| x != 0);
                if below || !shown {
                    put(c, v, 1);
                }
            }
        }
    }
    (false, cut)
}

/// a packed mask's bit `t` (a bit a triangle)
#[inline(always)]
fn bit(m: &[u32], t: usize) -> bool {
    (m[t >> 5] >> (t & 31)) & 1 != 0
}

/// maskTris: a packed triangle mask laid on an index (a hidden triangle's corners all its first)
pub fn mask_tris(a: &mut [u32], m: &[u32], body_tris: usize) {
    let n = ((body_tris as f64 / 3.0).ceil() as usize).min(m.len() * 32);
    for t in 0..n {
        if bit(m, t) {
            if let Some(&x) = a.get(3 * t) {
                put(a, 3 * t + 1, x);
                put(a, 3 * t + 2, x);
            }
        }
    }
}

/// hiddenVerts: the render vertices an editor's-level hide mask covers all round
pub fn hidden_verts(m: &[u32], f: &[u32], body_tris: usize, n: usize) -> Vec<u8> {
    let mut shown = vec![0u8; n];
    let mut v = vec![0u8; n];
    let tris = (body_tris as f64 / 3.0).ceil() as usize;
    for t in 0..tris {
        let hid = t < m.len() * 32 && bit(m, t);
        for k in 0..3 {
            if let Some(&x) = f.get(3 * t + k) {
                let x = x as usize;
                if hid {
                    if let Some(e) = v.get_mut(x) {
                        *e |= 1;
                    }
                } else {
                    put(&mut shown, x, 1);
                }
            }
        }
    }
    for x in 0..n {
        if shown[x] != 0 {
            v[x] = 0;
        }
    }
    v
}

/// fillCover: the outfit's hide at its street level over the editor's mesh, a vertex the level hasn't taking the state
/// of the nearest it has across the editor's triangles
pub fn fill_cover(f: &[u32], body_tris: usize, hid: &[u8], shown: &[u8]) -> Vec<u8> {
    let n = hid.len();
    let mut lab = vec![-1i8; n];
    let mut queue = vec![0u32; n];
    let (mut qh, mut qt) = (0usize, 0usize);
    for x in 0..n {
        if shown.get(x).is_some_and(|&s| s != 0) || hid[x] != 0 {
            lab[x] = if hid[x] != 0 { 1 } else { 0 };
            queue[qt] = x as u32;
            qt += 1;
        }
    }
    // (the editor's edges, each vertex's neighbours in one array)
    let nt = body_tris.min(f.len());
    let mut deg = vec![0i32; n + 1];
    for i in 0..nt {
        let k = f[i] as usize + 1;
        if k <= n {
            deg[k] += 2;
        }
    }
    for x in 0..n {
        deg[x + 1] += deg[x];
    }
    let mut at: Vec<i32> = deg[..n].to_vec();
    let mut nb = vec![0i32; deg[n].max(0) as usize];
    let mut i = 0;
    while i < body_tris {
        for k in 0..3 {
            // (a corner past the index is undefined: its count and its slot are a property the typed arrays drop, and
            // a neighbour past it is written as 0)
            let p = match f.get(i + k) {
                Some(&p) if (p as usize) < n => p as usize,
                _ => continue,
            };
            let q = f.get(i + (k + 1) % 3).map_or(0, |&x| x as i32);
            let r = f.get(i + (k + 2) % 3).map_or(0, |&x| x as i32);
            let w = at[p] as usize;
            put(&mut nb, w, q);
            put(&mut nb, w + 1, r);
            at[p] += 2;
        }
        i += 3;
    }
    while qh < qt {
        let x = queue[qh] as usize;
        qh += 1;
        for j in deg[x]..deg[x + 1] {
            let y = nb[j as usize] as usize;
            if y < n && lab[y] < 0 {
                lab[y] = lab[x];
                queue[qt] = y as u32;
                qt += 1;
            }
        }
    }
    lab.iter().map(|&l| (l == 1) as u8).collect()
}

/// a level's draw group: its first index, its count, its part (−1 the body's)
#[derive(Clone, Copy)]
pub struct Group {
    pub first: u32,
    pub count: u32,
    pub part: i32,
}

/// the levels by number: 0 the editor's, then close, near, middle, far (hair/lod.ts BodyLevel)
pub const MIDDLE: u8 = 3;
pub const FAR: u8 = 4;

/// hideAtLevel: the outfit's hide (`m`, fitted at `hide_level`) on a street level's index `a` (its triangles, `full`
/// untouched): the render vertices it hides all round, and at the level it was fitted at the cover over the editor's
/// mesh. `editor_hid`: the editor's mask's hiddenVerts, given when it would be asked for (`hide_level` not `level`)
#[allow(clippy::too_many_arguments)]
pub fn hide_at_level(level: u8, groups: Option<&[Group]>, a: &mut [u32], full: &[u32], n: usize, m: Option<&[u32]>, hide_level: u8, editor_hid: Option<&[u8]>,
    f: Option<&[u32]>, body_tris: usize) -> (Option<Vec<u8>>, Option<Vec<u8>>) {
    let (m, groups) = match (m, groups) {
        (Some(m), Some(g)) if n > 0 => (m, g),
        _ => return (None, None),
    };
    let body: Vec<Group> = groups.iter().copied().filter(|g| g.part < 0).collect();
    let range = |g: &Group| (g.first as usize..(g.first as usize + g.count as usize)).step_by(3);
    let fu = |i: usize| full.get(i).map(|&x| x as usize);
    let mut hide: Vec<usize> = Vec::new();
    if hide_level == level {
        // (the mask's bits are the level's body triangles in order, group after group)
        let mut t = 0usize;
        for g in &body {
            for i in range(g) {
                if t < m.len() * 32 && bit(m, t) {
                    hide.push(i);
                }
                t += 1;
            }
        }
        if level == MIDDLE || level == FAR {
            let mut on = vec![0u8; n];
            let mut was = vec![0u8; full.len()];
            for &i in &hide {
                put(&mut was, i, 1);
                for k in 0..3 {
                    if let Some(v) = fu(i + k) {
                        put(&mut on, v, 1);
                    }
                }
            }
            let onv = |o: Option<usize>| -> f64 { o.and_then(|v| on.get(v)).map_or(f64::NAN, |&x| x as f64) };
            for g in &body {
                for i in range(g) {
                    let w = was.get(i).is_some_and(|&x| x != 0);
                    if !w && onv(fu(i)) + onv(fu(i + 1)) + onv(fu(i + 2)) >= 2.0 {
                        hide.push(i);
                    }
                }
            }
        }
    } else {
        let hid = match editor_hid {
            Some(h) => h,
            None => return (None, None),
        };
        let hv = |o: Option<usize>| o.and_then(|v| hid.get(v)).is_some_and(|&x| x != 0);
        for g in &body {
            for i in range(g) {
                if hv(fu(i)) && hv(fu(i + 1)) && hv(fu(i + 2)) {
                    hide.push(i);
                }
            }
        }
    }
    if hide.is_empty() {
        return (None, None);
    }
    for &i in &hide {
        if let Some(&x) = a.get(i) {
            put(a, i + 1, x);
            put(a, i + 2, x);
        }
    }
    // (the vertices hidden all round: every body triangle at them hidden)
    let mut v = vec![0u8; n];
    let mut shown = vec![0u8; n];
    let mut set = vec![0u8; full.len()];
    for &i in &hide {
        put(&mut set, i, 1);
    }
    for g in &body {
        for i in range(g) {
            let h = set.get(i).is_some_and(|&x| x != 0);
            for k in 0..3 {
                if let Some(x) = fu(i + k) {
                    if h {
                        put(&mut v, x, 1);
                    } else {
                        put(&mut shown, x, 1);
                    }
                }
            }
        }
    }
    for x in 0..n {
        if shown[x] != 0 {
            v[x] = 0;
        }
    }
    let cover = match f {
        Some(f) if level == hide_level => Some(fill_cover(f, body_tris, &v, &shown)),
        _ => None,
    };
    (Some(v), cover)
}

/// levelLayer: a street level's skin and layer over the hem's field; each corner past the editor's layer (`verts` 1 at
/// a vertex of it) marked 2 and given back (the caller's `outer`, in order)
pub fn level_layer(full: &[u32], body: usize, hem: &[f32], iso: f64, verts: &mut [u8]) -> (Vec<u32>, Vec<u32>, Vec<u32>) {
    let (layer, skin, _) = base_layer_indices(full, body, hem, iso, 0.7);
    let mut outer = Vec::new();
    for &v in &layer {
        let v = v as usize;
        let marked = verts.get(v).is_some_and(|&x| x != 0);
        if !marked {
            put(verts, v, 2);
            outer.push(v as u32);
        }
    }
    (skin, layer, outer)
}

/// hemField: each render vertex's signed distance to the hem (the iso line on the editor's own triangles, the first
/// `body_tris` indices), iso at the hem and `reach` inside it 1
pub fn hem_field(field: &[f32], pos: &[f32], index: &[u32], body_tris: usize, iso: f64, reach: f64) -> Vec<f32> {
    let mut pts: Vec<f64> = Vec::new();
    let mut t = 0;
    while t < body_tris {
        for e in 0..3 {
            let (a, b) = (index.get(t + e).map(|&x| x as usize), index.get(t + (e + 1) % 3).map(|&x| x as usize));
            // (undefined > x is false: an index past the end goes on, with NaN fields, past the test below as well)
            if let (Some(a), Some(b)) = (a, b) {
                if a > b {
                    continue;
                }
            }
            let fa = a.map_or(f64::NAN, |a| at32(field, a)) - iso;
            let fb = b.map_or(f64::NAN, |b| at32(field, b)) - iso;
            if fa * fb >= 0.0 {
                continue;
            }
            let u = fa / (fa - fb);
            for k in 0..3 {
                let pa = a.map_or(f64::NAN, |a| at32(pos, 3 * a + k));
                let pb = b.map_or(f64::NAN, |b| at32(pos, 3 * b + k));
                pts.push(pa + (pb - pa) * u);
            }
        }
        t += 3;
    }
    let cell = reach / 2.0;
    let mut grid = Buckets::new(pts.len() / 3 + 1);
    let mut i = 0;
    while i + 2 < pts.len() {
        grid.push(cell_key((pts[i] / cell).floor(), (pts[i + 1] / cell).floor(), (pts[i + 2] / cell).floor()), i as u32);
        i += 3;
    }
    grid.seal();
    // (the cells within two of one that has points: a vertex in any other has none within reach)
    let mut near = KeyTable::new(16 * grid.table.len() + 1);
    let keys: Vec<u64> = grid.table.entries().map(|(k, _)| k).collect();
    for k in keys {
        let kf = if k == 0x7ff8_0000_0000_0000 { f64::NAN } else { f64::from_bits(k) };
        let cz = (kf % 1024.0) - 512.0;
        let cy = ((kf / 1024.0).floor() % 1024.0) - 512.0;
        let cx = (kf / 1_048_576.0).floor() - 512.0;
        for i in -2..=2 {
            for j in -2..=2 {
                for l in -2..=2 {
                    near.get_or(cell_key(cx + i as f64, cy + j as f64, cz + l as f64), 0);
                }
            }
        }
    }
    let mut out = vec![0f32; field.len()];
    let r2 = reach * reach;
    for v in 0..field.len() {
        let (x, y, z) = (at32(pos, 3 * v), at32(pos, 3 * v + 1), at32(pos, 3 * v + 2));
        let (cx, cy, cz) = ((x / cell).floor(), (y / cell).floor(), (z / cell).floor());
        let mut d2 = r2;
        if near.get(cell_key(cx, cy, cz)).is_some() {
            for i in -2..=2 {
                for j in -2..=2 {
                    for k in -2..=2 {
                        for &p in grid.list(cell_key(cx + i as f64, cy + j as f64, cz + k as f64)) {
                            let p = p as usize;
                            let (dx, dy, dz) = (pts[p] - x, pts[p + 1] - y, pts[p + 2] - z);
                            d2 = jmin(d2, dx * dx + dy * dy + dz * dz);
                        }
                    }
                }
            }
        }
        let d = d2.sqrt() / reach;
        let fv = field[v] as f64;
        out[v] = jmin(1.0, jmax(0.0, if fv >= iso { iso + (1.0 - iso) * d } else { iso * (1.0 - d) })) as f32;
    }
    out
}

/// what makeForm makes (LayerForm, less what the TypeScript adds round it: the level's name, the setup, the time)
pub struct Made {
    pub built: Built,
    pub pants_mode: bool,
    pub hidden: bool,
    pub cut: Option<Vec<u8>>,
    pub shown: bool,
    pub index: Vec<u32>,
    pub editor_hid: Option<Vec<u8>>,
    /// the level's: full, hem, skin, layer, index, hid
    pub lvl: Option<(Vec<u32>, Vec<f32>, Vec<u32>, Vec<u32>, Vec<u32>, Option<Vec<u8>>)>,
    pub outer: Vec<u32>,
    pub cover: Option<Vec<u8>>,
}

/// FormBody
pub struct Body {
    pub src: Vec<u32>,
    pub layer: Vec<f32>,
    pub pants: Vec<f32>,
    pub iso: f64,
    pub vertices: usize,
    pub index: Vec<u32>,
    pub body_tris: usize,
    pub rest_pos: Vec<f32>,
    pub rest_nrm: Vec<f32>,
}
/// FormLevel: its number, its triangles in render vertices, its groups
pub struct Level {
    pub name: u8,
    pub full: Vec<u32>,
    pub groups: Vec<Group>,
}
/// FormAsk (the garments as meshes; `lift`, `hide` and `shoe_hide` None when null)
pub struct Ask<'a> {
    pub level: u8,
    pub base_wanted: bool,
    pub pants_wanted: bool,
    pub cover: Option<Vec<Mesh<'a>>>,
    pub trim: bool,
    pub lift: Option<&'a [f32]>,
    pub hide: Option<&'a [u32]>,
    pub hide_level: u8,
    pub shoe_hide: Option<&'a [u32]>,
}
/// the hem fields made last for a body (FormMemo: four kept)
pub type Hems = Vec<(Vec<f32>, Vec<f32>)>;

/// makeForm: the switch's layer, as the figure would leave it after setLevel, setPantsCover and setGarmentHide
pub fn make_form(b: &Body, a: &Ask, levels: &[Level], memo: &mut Hems) -> Made {
    let n = b.vertices;
    let ix = &b.index[..];
    let iso = b.iso;
    let pants_mode = !a.base_wanted && a.pants_wanted;
    let base = if pants_mode { &b.pants[..] } else { &b.layer[..] };
    // (the pants against the outfit: their triangles as built, before any cut; coverPants)
    let (mut hidden, mut cut) = (false, None);
    if let Some(cover) = a.cover.as_ref().filter(|c| pants_mode && !c.is_empty()) {
        let t = layer_tris(&field_at(&b.src, base, n), ix, b.body_tris, iso);
        if !t.is_empty() {
            let hits = pants_hits(cover, &t, &b.rest_pos, &b.rest_nrm, ix);
            let lift = a.lift.filter(|l| l.len() == t.len());
            (hidden, cut) = pants_cover(&hits, &t, ix, &b.rest_pos, a.trim, lift);
        }
    }
    let built = build_layer(&b.src, base, n, ix, b.body_tris, iso, if pants_mode { cut.as_deref() } else { None });
    let shown = a.base_wanted || (a.pants_wanted && pants_mode && !hidden);
    let mut verts = vec![0u8; n];
    for &v in &built.layer {
        put(&mut verts, v as usize, 1);
    }
    let mut outer: Vec<u32> = Vec::new();
    let editor_hid = match a.hide {
        Some(h) if a.hide_level == 0 => Some(hidden_verts(h, ix, b.body_tris, n)),
        _ => None,
    };
    let mut lvl = None;
    let mut cover = None;
    if a.level != 0 {
        if let Some(l) = levels.iter().find(|l| l.name == a.level) {
            let body = l.groups.iter().find(|g| g.part < 0).map_or(l.full.len(), |g| g.count as usize);
            let f = &built.field;
            let at = memo.iter().position(|(mf, _)| crate::misc::same_f32(mf, &f));
            let hem = match at {
                Some(k) => memo[k].1.clone(),
                None => {
                    let hem = hem_field(f, &b.rest_pos, ix, b.body_tris, iso, 0.08);
                    memo.insert(0, (f.clone(), hem.clone()));
                    if memo.len() > 4 {
                        memo.pop();
                    }
                    hem
                }
            };
            let (skin, layer, more) = level_layer(&l.full, body, &hem, iso, &mut verts);
            outer.extend_from_slice(&more);
            let mut index = if shown { skin.clone() } else { l.full.clone() };
            let eh = if a.hide.is_some() && a.hide_level != a.level { editor_hid.as_deref() } else { None };
            let (hid, cv) = hide_at_level(a.level, Some(&l.groups), &mut index, &l.full, n, a.hide, a.hide_level, eh, Some(ix), b.body_tris);
            cover = cv;
            lvl = Some((l.full.clone(), hem, skin, layer, index, hid));
        }
    }
    // (the editor's index: the skin under the layer or the whole, the outfit's hide at the editor's level, the shoes')
    let mut index = if shown { built.skin.clone() } else { ix.to_vec() };
    if a.hide_level == 0 {
        if let Some(h) = a.hide {
            mask_tris(&mut index, h, b.body_tris);
        }
    }
    if let Some(h) = a.shoe_hide {
        mask_tris(&mut index, h, b.body_tris);
    }
    Made { built, pants_mode, hidden, cut, shown, index, editor_hid, lvl, outer, cover }
}
