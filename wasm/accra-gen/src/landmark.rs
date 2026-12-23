//! A hand-built model made ready to draw (src/gen/landmark.ts buildLandmark, in Rust since 22 Dec 2026): each part set at
//! the model's anchor on its ground, its walls' texture coordinates, the merge into one opaque, one glass and one clear
//! mesh, the repeated parts' matrices, the bounds. One call a model: TypeScript reads the file's JSON, walks its nodes
//! and knows the names (src/gen/landmarkKernel.ts), and hands over tables of numbers and the file's binary part.
//!
//! The arithmetic follows three.js step for step (Matrix4.compose, multiplyMatrices and applyMatrix4, the bounding
//! spheres), in f64 with an f32 store wherever three kept a value in a vertex buffer, so what comes out is, bit for bit,
//! what the TypeScript gave (tools/hero/landmark_parity.mjs, over every model there is).
//!
//! The finished meshes stay in the `Landmark` until the page's side has copied them out, so a pass over whole vertices
//! (the lamps' light worked into them) can run after `on` with nothing read twice: `Part::pos`, `nrm` and `extra`.

use accra_ground::js::hyp;
use accra_ground::GroundTerrain;
use wasm_bindgen::prelude::*;

/// three.js' Matrix4: column by column
type M4 = [f64; 16];
const IDENTITY: M4 = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

/// numbers an object of the scene (`objs`): its parent (-1: the scene), place, quaternion, scale
const OBJ: usize = 11;
/// numbers a primitive (`prims`): its object; 0 opaque, 1 glass, 2 clear; where its positions, normals and texture
/// coordinates (-1: none, or worked out) begin; its vertices; where its indices begin (-1: none), how many, the bytes of
/// one; its look's two words (aCol, aPbr); how it is set out (below); its ground group (0: none)
const PRIM: usize = 13;
/// numbers a repeated shape (`shapes`): its first primitive, how many, its object; where the copies' places, turns and
/// sizes begin (-1: none); how many copies; 1: they stand on the ground under each, 2: on the terrain whatever is there
const SHAPE: usize = 8;

/// a primitive's bits: laid on the ground vertex by vertex; its texture coordinates run level and up the slope it lies
/// on, whatever way it faces; and count courses of thatch up it
const DRAPE: i32 = 1;
const SLOPE: i32 = 2;
const COURSES: i32 = 4;

/// One drawn mesh: every triangle with its own three vertices.
#[derive(Default)]
pub struct Part {
    /// x east, y up, z south: metres in the scene (a repeated shape's: in its own axes)
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub uv: Vec<f32>,
    /// aCol, a word a vertex (its first byte lowest)
    pub col: Vec<u32>,
    /// aPbr, or a glass's aRoom, a word a vertex. aPbr's third byte (`>> 16 & 255`) is kept for the light the model's
    /// lamps give the vertex at night: 255 less the light, so 255, as every look has it, is none
    pub extra: Vec<u32>,
    pub sphere: [f64; 4],
}

impl Part {
    fn of(n: usize) -> Part {
        Part { pos: vec![0.0; n * 3], nrm: vec![0.0; n * 3], uv: vec![0.0; n * 2], col: vec![0; n], extra: vec![0; n], sphere: [0.0; 4] }
    }
}

/// a shape drawn many times: a matrix a copy, in the model's frame (from its anchor, at its ground level)
pub struct Shape {
    pub part: Part,
    pub mats: Vec<f32>,
    pub sphere: [f64; 4],
}

#[wasm_bindgen]
pub struct Landmark {
    /// opaque, glass, clear (None: none of it)
    pub(crate) parts: [Option<Part>; 3],
    shapes: Vec<Shape>,
    /// the ground's level at the model's own ground point
    g0: f64,
    pub(crate) tris: f64,
}

#[wasm_bindgen]
impl Landmark {
    /// the model on the terrain. `bin`: the file's binary part; `mid`: a byte a ground group, 1 for one that stands on the
    /// mean ground under it; `at`: the anchor (east, north), where its ground level is taken (from the anchor), the metres
    /// of a course of thatch
    pub fn on(bin: &[u8], objs: &[f64], prims: &[i32], shapes: &[i32], mid: &[u8], at: &[f64], t: &GroundTerrain) -> Result<Landmark, JsError> {
        t.with(|t| build(bin, objs, prims, shapes, mid, at, &|x, y| t.height_at(x, y))).map_err(|e| JsError::new(&e))
    }

    /// the model on level ground at `h`
    pub fn level(bin: &[u8], objs: &[f64], prims: &[i32], shapes: &[i32], mid: &[u8], at: &[f64], h: f64) -> Result<Landmark, JsError> {
        build(bin, objs, prims, shapes, mid, at, &|_, _| h).map_err(|e| JsError::new(&e))
    }

    /// Where everything lies in this module's memory: the ground's level, the triangles drawn; ten numbers for the
    /// opaque, the glass and the clear mesh (vertices; where the positions, normals, texture coordinates, colours and
    /// `extra` begin; the bounding sphere), all 0 where there is none; and sixteen a shape (the ten, its copies, where
    /// their matrices begin, the sphere round them all)
    pub fn info(&self) -> Vec<f64> {
        let mut o = Vec::with_capacity(32 + self.shapes.len() * 16);
        o.extend([self.g0, self.tris]);
        let part = |o: &mut Vec<f64>, p: &Part| {
            o.extend([p.col.len(), p.pos.as_ptr() as usize, p.nrm.as_ptr() as usize, p.uv.as_ptr() as usize, p.col.as_ptr() as usize, p.extra.as_ptr() as usize].map(|v| v as f64));
            o.extend(p.sphere);
        };
        for p in &self.parts {
            match p { Some(p) => part(&mut o, p), None => o.extend([0.0; 10]) }
        }
        for s in &self.shapes {
            part(&mut o, &s.part);
            o.extend([(s.mats.len() / 16) as f64, s.mats.as_ptr() as usize as f64]);
            o.extend(s.sphere);
        }
        o
    }
}

/// a primitive's row, read
struct Prim {
    obj: usize,
    kind: usize,
    pos: i32,
    nrm: i32,
    tex: i32,
    n: usize,
    idx: i32,
    count: usize,
    bytes: i32,
    col: u32,
    extra: u32,
    how: i32,
    group: usize,
}

impl Prim {
    fn of(r: &[i32]) -> Prim {
        Prim { obj: r[0] as usize, kind: r[1] as usize, pos: r[2], nrm: r[3], tex: r[4], n: r[5] as usize, idx: r[6], count: r[7] as usize,
            bytes: r[8], col: r[9] as u32, extra: r[10] as u32, how: r[11], group: r[12] as usize }
    }
    /// how many vertices it is drawn with
    fn corners(&self) -> usize { if self.idx < 0 { self.n } else { self.count } }
}

/// what stands on a ground group: its box on the plan (from the anchor), and the level it stands at
struct Group { x0: f64, x1: f64, z0: f64, z1: f64, base: f64 }

type Height<'a> = &'a dyn Fn(f64, f64) -> f64;
type R<T> = Result<T, String>;

/// `n` things of `N` bytes from `at` on
fn read<const N: usize>(bin: &[u8], at: i32, n: usize) -> R<&[[u8; N]]> {
    let a = at as usize;
    bin.get(a..a.saturating_add(n * N)).map(|b| b.as_chunks::<N>().0).ok_or_else(|| "glTF: an accessor runs past the file".into())
}
#[inline(always)]
fn num(b: &[u8], i: usize) -> f64 { f32::from_le_bytes([b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3]]) as f64 }
#[inline(always)]
fn f32r(v: f64) -> f64 { v as f32 as f64 }
/// `v || 1`
#[inline(always)]
fn or_one(v: f64) -> f64 { if v == 0.0 || v.is_nan() { 1.0 } else { v } }

/// Matrix4.compose
fn compose(t: [f64; 3], q: [f64; 4], s: [f64; 3]) -> M4 {
    let [x, y, z, w] = q;
    let (x2, y2, z2) = (x + x, y + y, z + z);
    let (xx, xy, xz) = (x * x2, x * y2, x * z2);
    let (yy, yz, zz) = (y * y2, y * z2, z * z2);
    let (wx, wy, wz) = (w * x2, w * y2, w * z2);
    [
        (1.0 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0.0,
        (xy - wz) * s[1], (1.0 - (xx + zz)) * s[1], (yz + wx) * s[1], 0.0,
        (xz + wy) * s[2], (yz - wx) * s[2], (1.0 - (xx + yy)) * s[2], 0.0,
        t[0], t[1], t[2], 1.0,
    ]
}

/// Matrix4.multiplyMatrices
fn mul(a: &M4, b: &M4) -> M4 {
    std::array::from_fn(|k| {
        let (c, r) = (k / 4 * 4, k % 4);
        a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3]
    })
}

/// Matrix3.getNormalMatrix: the inverse transpose of the upper 3 x 3 (none: zeros)
fn normal_matrix(m: &M4) -> [f64; 9] {
    let (n11, n21, n31, n12, n22, n32, n13, n23, n33) = (m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]);
    let (t11, t12, t13) = (n33 * n22 - n32 * n23, n32 * n13 - n33 * n12, n23 * n12 - n22 * n13);
    let det = n11 * t11 + n21 * t12 + n31 * t13;
    if det == 0.0 {
        return [0.0; 9];
    }
    let d = 1.0 / det;
    [
        t11 * d, t12 * d, t13 * d,
        (n31 * n23 - n33 * n21) * d, (n33 * n11 - n31 * n13) * d, (n21 * n13 - n23 * n11) * d,
        (n32 * n21 - n31 * n22) * d, (n31 * n12 - n32 * n11) * d, (n22 * n11 - n21 * n12) * d,
    ]
}

/// BufferGeometry.computeBoundingSphere: the middle of the box, then the farthest vertex
fn bound(pos: &[f32]) -> [f64; 4] {
    let v = pos.as_chunks::<3>().0;
    let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
    for p in v {
        for k in 0..3 {
            if p[k] < lo[k] { lo[k] = p[k]; }
            if p[k] > hi[k] { hi[k] = p[k]; }
        }
    }
    let c: [f64; 3] = std::array::from_fn(|k| (lo[k] as f64 + hi[k] as f64) * 0.5);
    let mut r2 = 0.0;
    for p in v {
        let (dx, dy, dz) = (c[0] - p[0] as f64, c[1] - p[1] as f64, c[2] - p[2] as f64);
        let d = dx * dx + dy * dy + dz * dz;
        if d > r2 { r2 = d; }
    }
    [c[0], c[1], c[2], r2.sqrt()]
}

/// Sphere.expandByPoint
fn expand(s: &mut [f64; 4], p: [f64; 3]) {
    if s[3] < 0.0 {
        *s = [p[0], p[1], p[2], 0.0];
        return;
    }
    let (dx, dy, dz) = (p[0] - s[0], p[1] - s[1], p[2] - s[2]);
    let sq = dx * dx + dy * dy + dz * dz;
    if sq > s[3] * s[3] {
        let len = sq.sqrt();
        let delta = (len - s[3]) * 0.5;
        let k = delta / len;
        s[0] += dx * k;
        s[1] += dy * k;
        s[2] += dz * k;
        s[3] += delta;
    }
}

/// Sphere.union with the sphere round `c`
fn union(s: &mut [f64; 4], c: [f64; 3], r: f64) {
    if r < 0.0 {
        return;
    }
    if s[3] < 0.0 {
        *s = [c[0], c[1], c[2], r];
        return;
    }
    if s[0] == c[0] && s[1] == c[1] && s[2] == c[2] {
        if r > s[3] { s[3] = r; }
        return;
    }
    let (vx, vy, vz) = (c[0] - s[0], c[1] - s[1], c[2] - s[2]);
    let inv = 1.0 / or_one((vx * vx + vy * vy + vz * vz).sqrt());
    let (vx, vy, vz) = (vx * inv * r, vy * inv * r, vz * inv * r);
    expand(s, [c[0] + vx, c[1] + vy, c[2] + vz]);
    expand(s, [c[0] - vx, c[1] - vy, c[2] - vz]);
}

/// The primitive's vertices into `v`, eight numbers each (place, normal, texture coordinates): moved by `e` (None: left
/// in the part's own axes), then set at `o`, or each on the ground under it (DRAPE).
fn finish(bin: &[u8], p: &Prim, e: Option<&M4>, o: [f64; 3], course: f64, height: Height, v: &mut Vec<[f32; 8]>) -> R<()> {
    let (pos, nrm) = (read::<12>(bin, p.pos, p.n)?, read::<12>(bin, p.nrm, p.n)?);
    let tex = if p.tex < 0 { None } else { Some(read::<8>(bin, p.tex, p.n)?) };
    let nm = e.map(normal_matrix);
    let (drape, slope, up) = (p.how & DRAPE != 0, p.how & SLOPE != 0, if p.how & COURSES != 0 { 1.0 / course } else { 1.0 });
    v.clear();
    v.reserve(p.n);
    for (i, (a, b)) in pos.iter().zip(nrm).enumerate() {
        let (mut px, mut py, mut pz) = (num(a, 0), num(a, 1), num(a, 2));
        let (mut nx, mut ny, mut nz) = (num(b, 0), num(b, 1), num(b, 2));
        if let (Some(e), Some(nm)) = (e, &nm) {
            let w = 1.0 / (e[3] * px + e[7] * py + e[11] * pz + e[15]);
            let tx = f32r((e[0] * px + e[4] * py + e[8] * pz + e[12]) * w);
            let ty = f32r((e[1] * px + e[5] * py + e[9] * pz + e[13]) * w);
            pz = f32r((e[2] * px + e[6] * py + e[10] * pz + e[14]) * w);
            px = tx;
            py = ty;
            let mx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
            let my = nm[1] * nx + nm[4] * ny + nm[7] * nz;
            let mz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
            let inv = 1.0 / or_one((mx * mx + my * my + mz * mz).sqrt());
            nx = f32r(mx * inv);
            ny = f32r(my * inv);
            nz = f32r(mz * inv);
        }
        let (x, z) = (px + o[0], pz + o[2]);
        let y = py + if drape { height(x, -z) } else { o[1] };
        // metres along the wall and above the part's ground; what lies flat has its place on the map (the shader's)
        let (s, t) = match tex {
            Some(uv) => (num(&uv[i], 0), 1.0 - num(&uv[i], 1)),
            None => {
                let hl = or_one(hyp(nx, nz));
                if ny.abs() < 0.7 || (slope && hl > 0.03) {
                    (x * (-nz / hl) + z * (nx / hl), if slope { (y - o[1]) / hl * up } else { y - o[1] })
                } else {
                    (x, -z)
                }
            }
        };
        v.push([x as f32, y as f32, z as f32, nx as f32, ny as f32, nz as f32, s as f32, t as f32]);
    }
    Ok(())
}

/// the vertices of `v` the primitive's indices name (or all of them in order), into `to` from its vertex `at` on
fn add(bin: &[u8], p: &Prim, v: &[[f32; 8]], to: &mut Part, at: &mut usize) -> R<()> {
    let (a, n) = (*at, p.corners());
    let pos = &mut to.pos.as_chunks_mut::<3>().0[a..a + n];
    let nrm = &mut to.nrm.as_chunks_mut::<3>().0[a..a + n];
    let uv = &mut to.uv.as_chunks_mut::<2>().0[a..a + n];
    let mut put = |k: usize, i: usize| -> bool {
        let Some(s) = v.get(i) else { return false };
        pos[k] = [s[0], s[1], s[2]];
        nrm[k] = [s[3], s[4], s[5]];
        uv[k] = [s[6], s[7]];
        true
    };
    let ok = match if p.idx < 0 { 0 } else { p.bytes } {
        0 => (0..n).all(|k| put(k, k)),
        1 => read::<1>(bin, p.idx, n)?.iter().enumerate().all(|(k, i)| put(k, i[0] as usize)),
        2 => read::<2>(bin, p.idx, n)?.iter().enumerate().all(|(k, i)| put(k, u16::from_le_bytes(*i) as usize)),
        _ => read::<4>(bin, p.idx, n)?.iter().enumerate().all(|(k, i)| put(k, u32::from_le_bytes(*i) as usize)),
    };
    if !ok {
        return Err("glTF: a triangle past its primitive's vertices".into());
    }
    to.col[a..a + n].fill(p.col);
    to.extra[a..a + n].fill(p.extra);
    *at = a + n;
    Ok(())
}

/// the ground groups' boxes round their parts, and the level each stands at: the lowest ground under it, or the mean
fn stand(bin: &[u8], prims: &[Prim], world: &[M4], mid: &[u8], anchor: [f64; 2], height: Height) -> R<Vec<Group>> {
    let mut groups: Vec<Group> = mid.iter()
        .map(|_| Group { x0: f64::INFINITY, x1: f64::NEG_INFINITY, z0: f64::INFINITY, z1: f64::NEG_INFINITY, base: 0.0 }).collect();
    for p in prims.iter().filter(|p| p.group > 0) {
        let (g, e) = (&mut groups[p.group - 1], &world[p.obj]);
        for a in read::<12>(bin, p.pos, p.n)? {
            let (x, y, z) = (num(a, 0), num(a, 1), num(a, 2));
            let w = 1.0 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
            let tx = f32r((e[0] * x + e[4] * y + e[8] * z + e[12]) * w);
            let tz = f32r((e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
            if tx < g.x0 { g.x0 = tx; }
            if tx > g.x1 { g.x1 = tx; }
            if tz < g.z0 { g.z0 = tz; }
            if tz > g.z1 { g.z1 = tz; }
        }
    }
    for (g, &mid) in groups.iter_mut().zip(mid) {
        let (mut lo, mut sum) = (f64::INFINITY, 0.0);
        for (fx, fz) in [(0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (0.5, 0.5)] {
            let (x, z) = (anchor[0] + g.x0 + (g.x1 - g.x0) * fx, g.z0 + (g.z1 - g.z0) * fz);
            let h = height(x, anchor[1] - z);
            if h < lo { lo = h; }
            sum += h;
        }
        g.base = if mid != 0 { sum / 5.0 } else { lo };
    }
    Ok(groups)
}

/// the level of the group whose box holds the point (the one whose middle is nearest)
fn group_at(groups: &[Group], x: f64, z: f64) -> Option<f64> {
    let (mut best, mut bd) = (None, f64::INFINITY);
    for g in groups {
        if x < g.x0 - 0.5 || x > g.x1 + 0.5 || z < g.z0 - 0.5 || z > g.z1 + 0.5 {
            continue;
        }
        let d = hyp(x - (g.x0 + g.x1) / 2.0, z - (g.z0 + g.z1) / 2.0);
        if d < bd {
            bd = d;
            best = Some(g.base);
        }
    }
    best
}

fn build(bin: &[u8], objs: &[f64], prims: &[i32], shapes: &[i32], mid: &[u8], at: &[f64], height: Height) -> R<Landmark> {
    let [ax, ay, gx, gy, course] = at[..] else { return Err("landmark: not a place".into()) };
    // each object's place in the model (its parent comes before it)
    let mut world: Vec<M4> = Vec::with_capacity(objs.len() / OBJ);
    for o in objs.as_chunks::<OBJ>().0 {
        let local = compose([o[1], o[2], o[3]], [o[4], o[5], o[6], o[7]], [o[8], o[9], o[10]]);
        world.push(mul(if o[0] < 0.0 { &IDENTITY } else { &world[o[0] as usize] }, &local));
    }
    let g0 = height(ax + gx, ay + gy);
    let prims: Vec<Prim> = prims.as_chunks::<PRIM>().0.iter().map(|r| Prim::of(r)).collect();
    let shape_rows = shapes.as_chunks::<SHAPE>().0;
    // (the shapes' primitives come after the others)
    let own = shape_rows.first().map_or(prims.len(), |s| s[0] as usize);
    let groups = stand(bin, &prims[..own], &world, mid, [ax, ay], height)?;

    // ---- the merged meshes
    let mut v: Vec<[f32; 8]> = Vec::new();
    let mut counts = [0usize; 3];
    for p in &prims[..own] { counts[p.kind] += p.corners(); }
    let mut parts = counts.map(|n| (n > 0).then(|| Part::of(n)));
    let mut ends = [0usize; 3];
    for p in &prims[..own] {
        let base = if p.group > 0 { groups[p.group - 1].base } else { g0 };
        finish(bin, p, Some(&world[p.obj]), [ax, base, -ay], course, height, &mut v)?;
        if let Some(to) = &mut parts[p.kind] { add(bin, p, &v, to, &mut ends[p.kind])?; }
    }
    for p in parts.iter_mut().flatten() { p.sphere = bound(&p.pos); }
    let mut tris = counts.iter().sum::<usize>() as f64 / 3.0;

    // ---- the repeated parts
    let mut made = Vec::with_capacity(shape_rows.len());
    for &[first, many, obj, tr, ro, sc, copies, how] in shape_rows {
        let of = &prims[first as usize..(first + many) as usize];
        let mut part = Part::of(of.iter().map(Prim::corners).sum());
        let mut end = 0;
        for p in of {
            finish(bin, p, None, [0.0; 3], course, height, &mut v)?;
            add(bin, p, &v, &mut part, &mut end)?;
        }
        part.sphere = bound(&part.pos);
        let n = copies as usize;
        let list = |at: i32| if at < 0 { Ok(None) } else { read::<12>(bin, at, n).map(Some) };
        let (tr, sc, ro) = (list(tr)?, list(sc)?, if ro < 0 { None } else { Some(read::<16>(bin, ro, n)?) });
        let mut mats = vec![0f32; n * 16];
        let mut sphere = [0.0, 0.0, 0.0, -1.0];
        for (i, m) in mats.as_chunks_mut::<16>().0.iter_mut().enumerate() {
            let three = |l: Option<&[[u8; 12]]>, or: f64| l.map_or([or; 3], |l| [num(&l[i], 0), num(&l[i], 1), num(&l[i], 2)]);
            let q = ro.map_or([0.0, 0.0, 0.0, 1.0], |l| [num(&l[i], 0), num(&l[i], 1), num(&l[i], 2), num(&l[i], 3)]);
            // (three's loader kept each copy's own matrix in a float32 buffer before the node's was applied)
            let mut im = mul(&world[obj as usize], &compose(three(tr, 0.0), q, three(sc, 1.0)).map(f32r));
            if how & 1 != 0 {
                let on = if how & 2 != 0 { None } else { group_at(&groups, im[12], im[14]) };
                let base = on.unwrap_or_else(|| height(ax + im[12], ay - im[14]));
                let mut lift = IDENTITY;
                lift[13] = base - g0;
                im = mul(&lift, &im);
            }
            *m = im.map(|v| v as f32);
            // InstancedMesh.computeBoundingSphere: the shape's sphere moved by each copy, united
            let (m, c) = (m.map(f64::from), part.sphere);
            let w = 1.0 / (m[3] * c[0] + m[7] * c[1] + m[11] * c[2] + m[15]);
            let len = |k: usize| m[k] * m[k] + m[k + 1] * m[k + 1] + m[k + 2] * m[k + 2];
            let scale = len(0).max(len(4)).max(len(8)).sqrt();
            let to = |r: usize| (m[r] * c[0] + m[r + 4] * c[1] + m[r + 8] * c[2] + m[r + 12]) * w;
            union(&mut sphere, [to(0), to(1), to(2)], c[3] * scale);
        }
        tris += part.col.len() as f64 / 3.0 * copies as f64;
        made.push(Shape { part, mats, sphere });
    }
    Ok(Landmark { parts, shapes: made, g0, tris })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// two triangles leaning on a wall and lying flat, as a file has them
    fn file() -> Vec<u8> {
        let pos: [f32; 18] = [0.0, 0.0, 0.0, 4.0, 0.0, 0.0, 4.0, 3.0, 0.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 2.0, 0.0, 2.0];
        let nrm: [f32; 18] = [0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0];
        let mut b: Vec<u8> = pos.iter().chain(&nrm).flat_map(|v| v.to_le_bytes()).collect();
        b.extend([2u8, 1, 0, 3, 4, 5]);
        b
    }
    const AT: [f64; 5] = [100.0, 50.0, 0.0, 0.0, 0.2];
    const ROOT: [f64; 11] = [-1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0];

    #[test]
    fn a_wall_and_a_floor() {
        let prim = [0, 0, 0, 72, -1, 6, 144, 6, 1, 0x11223344, 0x00ff_0000, 0, 0];
        let m = build(&file(), &ROOT, &prim, &[], &[], &AT, &|_, _| 7.0).unwrap();
        let p = m.parts[0].as_ref().unwrap();
        // (z south: 50 north of the origin is -50; the wall's u runs along it, its v from its own ground)
        assert_eq!(&p.pos[..9], &[104.0, 10.0, -50.0, 104.0, 7.0, -50.0, 100.0, 7.0, -50.0]);
        assert_eq!(&p.uv[..6], &[-104.0, 3.0, -104.0, 0.0, -100.0, 0.0]);
        assert_eq!(&p.uv[6..], &[100.0, 50.0, 102.0, 50.0, 102.0, 48.0]);
        assert_eq!((p.col[5], p.extra[0] >> 16 & 255, m.tris, m.g0), (0x11223344, 255, 2.0, 7.0));
    }

    #[test]
    fn copies_on_a_slope_and_a_bad_index() {
        // two copies, 10 m apart, each on the ground under it (a metre up for every ten east)
        let mut b = file();
        b.resize(152, 0);
        b.extend([0.0f32, 0.0, 0.0, 10.0, 0.0, 0.0].iter().flat_map(|v| v.to_le_bytes()));
        let prim = [0, 0, 0, 72, -1, 6, -1, 0, 0, 0, 0, 0, 0];
        let h = |x: f64, _: f64| x / 10.0;
        let m = build(&b, &ROOT, &prim, &[0, 1, 0, 152, -1, -1, 2, 1], &[], &AT, &h).unwrap();
        assert!(m.parts.iter().all(Option::is_none));
        let s = &m.shapes[0];
        assert_eq!((s.mats[12], s.mats[13], s.mats[28], s.mats[29]), (0.0, 0.0, 10.0, 1.0));
        assert!((s.sphere[0] - 7.0).abs() < 1e-6 && s.sphere[3] > 7.0);
        b[144] = 9;
        assert!(build(&b, &ROOT, &[0, 0, 0, 72, -1, 6, 144, 6, 1, 0, 0, 0, 0], &[], &[], &AT, &h).is_err());
        assert!(build(&b[..100], &ROOT, &prim, &[], &[], &AT, &h).is_err());
    }
}
