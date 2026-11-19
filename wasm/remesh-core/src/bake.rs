//! The bake: what the original looks like, written into the new mesh's atlas.
//!
//! For each texel of the atlas that a triangle of the new mesh covers: the point of the new surface it stands for,
//! then the point of the original that belongs to it (along the new surface's normal, outwards or inwards, whichever
//! is nearer; the nearest point of the original where the normal meets nothing), then the original's material there:
//! base colour, roughness, metalness, occlusion, emission, and its normal (its normal map applied) written in the new
//! mesh's tangent space, so the detail the new mesh no longer has in its shape is kept in its shading.
//!
//! In two parts so the page can show progress: `begin` decides which triangle owns each texel (quick), `step` fills
//! rows (the cost), `finish` spreads the charts' edges outwards so filtering never reaches an unwritten texel.
//!
//! The tangent frame is three.js's when a mesh has tangents: T, B = cross(N, T) * w and N interpolated across the
//! triangle, each made unit length, not made square to each other (src/viewer.ts gives it the same tangents).

use crate::atlas::Unwrapped;
use crate::bvh::Near;
use crate::math::{linear_to_srgb8, unit8, v3, V3};
use crate::source::{Material, Source};

const EMPTY: u8 = 255;

pub struct BakeJob {
    pub size: usize,
    samples: usize,
    max_dist: f32,
    owner: Vec<u32>,
    prio: Vec<u8>,
    pub color: Vec<u8>,
    pub normal: Vec<u8>,
    pub orm: Vec<u8>,
    pub emissive: Vec<u8>,
    pub any_emissive: bool,
    pub any_alpha: bool,
    row: usize,
    /// texels written; those that fell back to the nearest point
    pub covered: usize,
    pub fallback: usize,
}

struct Shade {
    col: [f32; 4],
    n: V3,
    orm: [f32; 3],
    em: [f32; 3],
    fallback: bool,
}

const JITTER4: [(f32, f32); 4] = [(-0.125, -0.375), (0.375, -0.125), (-0.375, 0.125), (0.125, 0.375)];

impl BakeJob {
    /// `samples`: 1 or 4 a texel; `max_dist`: how far along the normal the original is looked for
    pub fn begin(out: &Unwrapped, size: usize, samples: usize, max_dist: f32) -> BakeJob {
        let size = size.clamp(16, 8192);
        let n = size * size;
        let mut job = BakeJob {
            size,
            samples: if samples >= 4 { 4 } else { 1 },
            max_dist,
            owner: vec![u32::MAX; n],
            prio: vec![EMPTY; n],
            color: vec![0; n * 4],
            normal: vec![0; n * 4],
            orm: vec![0; n * 4],
            emissive: vec![0; n * 4],
            any_emissive: false,
            any_alpha: false,
            row: 0,
            covered: 0,
            fallback: 0,
        };
        let s = size as f32;
        for (ti, t) in out.tris.iter().enumerate() {
            let p: [[f32; 2]; 3] = [0, 1, 2].map(|k| [out.uv[t[k] as usize][0] * s, out.uv[t[k] as usize][1] * s]);
            let a2 = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
            if a2.abs() < 1e-12 {
                continue;
            }
            // distance (texels) from each edge to its opposite corner
            let height: [f32; 3] = [0, 1, 2].map(|k| {
                let (a, b) = (p[(k + 1) % 3], p[(k + 2) % 3]);
                a2.abs() / ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt().max(1e-12)
            });
            let x0 = (p[0][0].min(p[1][0]).min(p[2][0]) - 1.0).floor().max(0.0) as usize;
            let x1 = ((p[0][0].max(p[1][0]).max(p[2][0]) + 1.0).ceil() as usize).min(size - 1);
            let y0 = (p[0][1].min(p[1][1]).min(p[2][1]) - 1.0).floor().max(0.0) as usize;
            let y1 = ((p[0][1].max(p[1][1]).max(p[2][1]) + 1.0).ceil() as usize).min(size - 1);
            let inv = 1.0 / a2;
            for y in y0..=y1 {
                for x in x0..=x1 {
                    let (cx, cy) = (x as f32 + 0.5, y as f32 + 0.5);
                    let b0 = ((p[1][0] - cx) * (p[2][1] - cy) - (p[1][1] - cy) * (p[2][0] - cx)) * inv;
                    let b1 = ((p[2][0] - cx) * (p[0][1] - cy) - (p[2][1] - cy) * (p[0][0] - cx)) * inv;
                    let b2 = 1.0 - b0 - b1;
                    // how far outside (texels): inside wins, then the nearest triangle within a texel
                    let outside = (-b0 * height[0]).max(-b1 * height[1]).max(-b2 * height[2]);
                    if outside > 1.0 {
                        continue;
                    }
                    let pr = if outside <= 0.0 { 0 } else { 1 + (outside * 252.0) as u8 };
                    let k = y * size + x;
                    if pr < job.prio[k] {
                        job.prio[k] = pr;
                        job.owner[k] = ti as u32;
                    }
                }
            }
        }
        job
    }

    pub fn done(&self) -> bool {
        self.row >= self.size
    }

    /// fill the next `rows` rows; returns the share done
    pub fn step(&mut self, src: &Source, out: &Unwrapped, rows: usize) -> f32 {
        let size = self.size;
        let s = size as f32;
        let end = (self.row + rows.max(1)).min(size);
        for y in self.row..end {
            for x in 0..size {
                let k = y * size + x;
                let ti = self.owner[k];
                if ti == u32::MAX {
                    continue;
                }
                let t = out.tris[ti as usize];
                let p: [[f32; 2]; 3] = [0, 1, 2].map(|j| [out.uv[t[j] as usize][0] * s, out.uv[t[j] as usize][1] * s]);
                let a2 = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
                let inv = 1.0 / a2;
                let bary = |cx: f32, cy: f32| -> [f32; 3] {
                    let b0 = ((p[1][0] - cx) * (p[2][1] - cy) - (p[1][1] - cy) * (p[2][0] - cx)) * inv;
                    let b1 = ((p[2][0] - cx) * (p[0][1] - cy) - (p[2][1] - cy) * (p[0][0] - cx)) * inv;
                    [b0, b1, 1.0 - b0 - b1]
                };
                let (cx, cy) = (x as f32 + 0.5, y as f32 + 0.5);
                let mut col = [0.0f32; 4];
                let mut nn = V3::ZERO;
                let mut orm = [0.0f32; 3];
                let mut em = [0.0f32; 3];
                let mut fell = false;
                let count = self.samples;
                for j in 0..count {
                    let (dx, dy) = if count == 1 { (0.0, 0.0) } else { JITTER4[j] };
                    let sh = shade(src, out, t, bary(cx + dx, cy + dy), self.max_dist);
                    for c in 0..4 {
                        col[c] += sh.col[c];
                    }
                    for c in 0..3 {
                        orm[c] += sh.orm[c];
                        em[c] += sh.em[c];
                    }
                    nn += sh.n;
                    fell |= sh.fallback;
                }
                let w = 1.0 / count as f32;
                self.covered += 1;
                self.fallback += fell as usize;
                let o = k * 4;
                self.color[o] = linear_to_srgb8(col[0] * w);
                self.color[o + 1] = linear_to_srgb8(col[1] * w);
                self.color[o + 2] = linear_to_srgb8(col[2] * w);
                self.color[o + 3] = unit8(col[3] * w);
                if self.color[o + 3] < 255 {
                    self.any_alpha = true;
                }
                self.orm[o] = unit8(orm[0] * w);
                self.orm[o + 1] = unit8(orm[1] * w);
                self.orm[o + 2] = unit8(orm[2] * w);
                self.orm[o + 3] = 255;
                self.emissive[o] = linear_to_srgb8(em[0] * w);
                self.emissive[o + 1] = linear_to_srgb8(em[1] * w);
                self.emissive[o + 2] = linear_to_srgb8(em[2] * w);
                self.emissive[o + 3] = 255;
                if em[0] + em[1] + em[2] > 1e-4 {
                    self.any_emissive = true;
                }
                let ts = to_tangent_space(out, t, bary(cx, cy), nn.norm());
                self.normal[o] = unit8(ts.x * 0.5 + 0.5);
                self.normal[o + 1] = unit8(ts.y * 0.5 + 0.5);
                self.normal[o + 2] = unit8(ts.z * 0.5 + 0.5);
                self.normal[o + 3] = 255;
            }
        }
        self.row = end;
        end as f32 / size as f32
    }

    /// spread each chart's edge outwards by `dilate` texels, and give what is left the mean of what was written
    pub fn finish(&mut self, dilate: usize) {
        let size = self.size;
        let n = size * size;
        // 0 unwritten, 1 written, 2 next to be written
        let mut state: Vec<u8> = self.owner.iter().map(|&o| (o != u32::MAX) as u8).collect();
        let mut frontier: Vec<u32> = Vec::new();
        let near = |k: usize, f: &mut dyn FnMut(usize)| {
            let (x, y) = (k % size, k / size);
            for dy in -1i32..=1 {
                for dx in -1i32..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let (xx, yy) = (x as i32 + dx, y as i32 + dy);
                    if xx >= 0 && yy >= 0 && (xx as usize) < size && (yy as usize) < size {
                        f(yy as usize * size + xx as usize);
                    }
                }
            }
        };
        for k in 0..n {
            if state[k] == 1 {
                near(k, &mut |j| {
                    if state[j] == 0 {
                        state[j] = 2;
                        frontier.push(j as u32);
                    }
                });
            }
        }
        let mut vals: Vec<[u8; 16]> = Vec::new();
        for _ in 0..dilate {
            if frontier.is_empty() {
                break;
            }
            vals.clear();
            for &k in &frontier {
                let mut acc = [0u32; 16];
                let mut cnt = 0u32;
                near(k as usize, &mut |j| {
                    if state[j] == 1 {
                        cnt += 1;
                        let o = j * 4;
                        for c in 0..4 {
                            acc[c] += self.color[o + c] as u32;
                            acc[4 + c] += self.normal[o + c] as u32;
                            acc[8 + c] += self.orm[o + c] as u32;
                            acc[12 + c] += self.emissive[o + c] as u32;
                        }
                    }
                });
                let cnt = cnt.max(1);
                let mut v = [0u8; 16];
                for c in 0..16 {
                    v[c] = ((acc[c] + cnt / 2) / cnt) as u8;
                }
                vals.push(v);
            }
            for (i, &k) in frontier.iter().enumerate() {
                let o = k as usize * 4;
                let v = &vals[i];
                self.color[o..o + 4].copy_from_slice(&v[0..4]);
                self.normal[o..o + 4].copy_from_slice(&v[4..8]);
                self.orm[o..o + 4].copy_from_slice(&v[8..12]);
                self.emissive[o..o + 4].copy_from_slice(&v[12..16]);
            }
            let mut next: Vec<u32> = Vec::new();
            for &k in &frontier {
                state[k as usize] = 1;
            }
            for &k in &frontier {
                near(k as usize, &mut |j| {
                    if state[j] == 0 {
                        state[j] = 2;
                        next.push(j as u32);
                    }
                });
            }
            frontier = next;
        }
        // the rest: the mean colour (so small mip levels do not darken towards the charts' edges), a flat normal
        let mut acc = [0u64; 12];
        let mut cnt = 0u64;
        for k in 0..n {
            if self.owner[k] != u32::MAX {
                cnt += 1;
                let o = k * 4;
                for c in 0..4 {
                    acc[c] += self.color[o + c] as u64;
                    acc[4 + c] += self.orm[o + c] as u64;
                    acc[8 + c] += self.emissive[o + c] as u64;
                }
            }
        }
        let cnt = cnt.max(1);
        let mean: Vec<u8> = acc.iter().map(|a| (a / cnt) as u8).collect();
        for k in 0..n {
            if state[k] == 1 {
                continue;
            }
            let o = k * 4;
            self.color[o..o + 3].copy_from_slice(&mean[0..3]);
            self.color[o + 3] = 255;
            self.normal[o..o + 4].copy_from_slice(&[128, 128, 255, 255]);
            self.orm[o..o + 3].copy_from_slice(&mean[4..7]);
            self.orm[o + 3] = 255;
            self.emissive[o..o + 3].copy_from_slice(&mean[8..11]);
            self.emissive[o + 3] = 255;
        }
        self.owner = Vec::new();
        self.prio = Vec::new();
    }
}

/// the point of the original that belongs to `p` of the new surface (normal `n`)
fn find(src: &Source, p: V3, n: V3, max_dist: f32) -> Option<(Near, bool)> {
    let bvh = src.bvh.as_ref()?;
    // (a face of the original turned away from the new surface is the far side of something: not what is drawn here)
    let facing = |tri: u32| src.geo_normal(tri).dot(n) > 0.0;
    let outward = bvh.ray(p, n, max_dist, facing);
    let inward = bvh.ray(p, -n, max_dist, facing);
    match (outward, inward) {
        (Some(a), Some(b)) => Some((if a.d <= b.d { a } else { b }, false)),
        (Some(a), None) | (None, Some(a)) => Some((a, false)),
        (None, None) => bvh.closest(p, f32::INFINITY).map(|h| (h, true)),
    }
}

fn shade(src: &Source, out: &Unwrapped, t: [u32; 3], b: [f32; 3], max_dist: f32) -> Shade {
    let (i0, i1, i2) = (t[0] as usize, t[1] as usize, t[2] as usize);
    let p = out.pos[i0] * b[0] + out.pos[i1] * b[1] + out.pos[i2] * b[2];
    let mut n = (out.nrm[i0] * b[0] + out.nrm[i1] * b[1] + out.nrm[i2] * b[2]).norm();
    if n == V3::ZERO {
        n = (out.pos[i1] - out.pos[i0]).cross(out.pos[i2] - out.pos[i0]).norm();
    }
    let Some((h, fallback)) = find(src, p, n, max_dist) else {
        return Shade { col: [0.8, 0.8, 0.8, 1.0], n, orm: [1.0, 0.8, 0.0], em: [0.0; 3], fallback: true };
    };
    let default = Material::default();
    let m = src.materials.get(src.tri_mat[h.tri as usize] as usize).unwrap_or(&default);
    let uv = src.uv_at(&h);
    let st = src.tris[h.tri as usize];

    let mut col = m.base;
    if let Some(c) = src.tex_srgb(m.base_tex, uv) {
        for k in 0..4 {
            col[k] *= c[k];
        }
    }
    if !src.col.is_empty() {
        for k in 0..4 {
            col[k] *= src.col[st[0] as usize][k] * h.b[0] + src.col[st[1] as usize][k] * h.b[1] + src.col[st[2] as usize][k] * h.b[2];
        }
    }
    col[3] = match m.alpha_mode {
        0 => 1.0,
        1 => (col[3] >= m.alpha_cutoff) as u8 as f32,
        _ => col[3],
    };
    let occ = src.tex(m.occ_tex, uv).map_or(1.0, |c| c[0]);
    let rough = m.roughness * src.tex(m.rough_tex, uv).map_or(1.0, |c| c[1]);
    let metal = m.metallic * src.tex(m.metal_tex, uv).map_or(1.0, |c| c[2]);
    let mut em = m.emissive;
    if let Some(c) = src.tex_srgb(m.emissive_tex, uv) {
        for k in 0..3 {
            em[k] *= c[k];
        }
    }

    let mut ns = src.normal_at(&h);
    if m.normal_tex >= 0 && !src.tan.is_empty() {
        if let Some(c) = src.tex(m.normal_tex, uv) {
            let tg = |i: u32| v3(src.tan[i as usize][0], src.tan[i as usize][1], src.tan[i as usize][2]);
            let tt = tg(st[0]) * h.b[0] + tg(st[1]) * h.b[1] + tg(st[2]) * h.b[2];
            let tt = (tt - ns * ns.dot(tt)).norm();
            let mut w = src.tan[st[0] as usize][3];
            // (a texture three flips has its rows the other way up: so its bitangent)
            if src.textures[m.normal_tex as usize].flip_v {
                w = -w;
            }
            let bb = ns.cross(tt) * w;
            let (x, y, z) = ((c[0] * 2.0 - 1.0) * m.normal_scale, (c[1] * 2.0 - 1.0) * m.normal_scale, c[2] * 2.0 - 1.0);
            let pert = (tt * x + bb * y + ns * z).norm();
            if pert != V3::ZERO {
                ns = pert;
            }
        }
    }
    if ns.dot(n) < 0.0 {
        ns = -ns;
    }
    Shade { col, n: ns, orm: [occ, rough, metal], em, fallback }
}

/// a world-space normal in the new mesh's tangent space at a point of one of its triangles
fn to_tangent_space(out: &Unwrapped, t: [u32; 3], b: [f32; 3], ns: V3) -> V3 {
    let mut tt = V3::ZERO;
    let mut bb = V3::ZERO;
    let mut nn = V3::ZERO;
    for k in 0..3 {
        let i = t[k] as usize;
        let tv = v3(out.tan[i][0], out.tan[i][1], out.tan[i][2]);
        tt += tv * b[k];
        bb += (out.nrm[i].cross(tv) * out.tan[i][3]).norm() * b[k];
        nn += out.nrm[i] * b[k];
    }
    let (tt, bb, nn) = (tt.norm(), bb.norm(), nn.norm());
    let det = tt.dot(bb.cross(nn));
    if det.abs() < 1e-6 || ns == V3::ZERO {
        return v3(0.0, 0.0, 1.0);
    }
    let x = ns.dot(bb.cross(nn)) / det;
    let y = tt.dot(ns.cross(nn)) / det;
    let z = tt.dot(bb.cross(ns)) / det;
    let v = v3(x, y, z.max(0.02)).norm();
    if v == V3::ZERO {
        v3(0.0, 0.0, 1.0)
    } else {
        v
    }
}
