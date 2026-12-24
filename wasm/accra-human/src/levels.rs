//! The street's levels (ADR-0014, PROMPT §11.1-11.2): close, near, middle and far, cut offline from the editor's
//! topology by tools/human/levels.mjs (levels.bin, HLVL v1), so a level's every vertex is an editor vertex. A level is
//! baked by gathering the editor's bake at its vertices: one DNA, one morph, every level, and nothing decimated at
//! runtime.
//!
//! - **The correspondence** is made once per pack: each level vertex (a base or part vertex and its UV) is found among
//!   the bake's render vertices; the far level has no UVs and takes the vertex's first render vertex (its position
//!   and normal are the same on every side of a seam).
//! - **The skin** is the editor's street skin, read at the vertex and cut per level: close keeps the 48 bones (the
//!   fingers too) at 4 influences; near, middle and far fold the fingers into their hands (Clay's 18-bone street rig)
//!   at 4, 2 and 1 influences. A cut drops the lightest and renormalises; it is made once per pack.
//! - **The bake** copies positions, normals and tangents (no tangents at the far level, which has no UVs): it
//!   allocates nothing, and the same bake gives the same bits. The far level makes its own normals from its own
//!   triangles (area-weighted, in index order): its cut let the mouth's and eye sockets' inner vertices onto the face,
//!   and their editor normals face in (levels.py NMIN keeps the other levels from that, so they gather the editor's).
//!
//! HLVL v1, little-endian: "HLVL" u16 version u16 levels u16 parts u16 0; per level: u16 groups u16 0; per group (the
//! body first): u16 part (0xFFFF the body, else face.json's part index) u16 0 u32 n u32 t, u16[n] the group's own
//! vertex, u16[n] its UV (0xFFFF none), u16[3t] triangles, padded to 4 bytes.

use std::rc::Rc;
use crate::bake::Topology;
use crate::rig::INFLUENCES as RENDER_INFLUENCES;

pub const MAGIC: &[u8; 4] = b"HLVL";
pub const VERSION: u16 = 1;
pub const NONE: u16 = 0xFFFF;
pub const NAMES: [&str; 4] = ["close", "near", "middle", "far"];
/// influences kept per level, and whether the fingers fold into the hands (Clay's 18-bone rig)
pub const INFLUENCES: [usize; 4] = [4, 4, 2, 1];
pub const FOLD: [bool; 4] = [false, true, true, true];
/// the levels that make their own normals (the far level's), not the editor's
pub const OWN_NORMALS: [bool; 4] = [false, false, false, true];
/// the street rig's hands (rig.rs STREET order), and where each side's 15 finger bones start
const HAND_L: u8 = 7;
const HAND_R: u8 = 10;
const FINGERS_L: u8 = 18;
const FINGERS_R: u8 = 33;
/// the slots a level vertex's skin has (the unused ones weigh 0)
pub const SLOTS: usize = 4;

#[derive(Clone)]
pub struct Group {
    /// NONE the body, else the face part's index
    pub part: u16,
    /// first index and index count in the level's index
    pub first: u32,
    pub count: u32,
}

#[derive(Clone)]
pub struct Level {
    pub name: &'static str,
    /// per level vertex: the bake's render vertex it gathers
    pub render: Rc<Vec<u32>>,
    pub index: Rc<Vec<u32>>,
    pub groups: Rc<Vec<Group>>,
    pub uv: bool,
    /// per level vertex: SLOTS street bones (heaviest first) and their weights (summing to 1)
    pub skin_index: Rc<Vec<u8>>,
    pub skin_weight: Rc<Vec<f32>>,
    /// the last bake: 3, 3 and 4 floats a level vertex (no tangents without UVs)
    pub position: Vec<f32>,
    pub normal: Vec<f32>,
    pub tangent: Vec<f32>,
}

#[derive(Clone)]
pub struct Levels {
    pub levels: Vec<Level>,
}

fn u16_at(b: &[u8], o: usize) -> Result<u16, String> {
    b.get(o..o + 2).map(|s| u16::from_le_bytes([s[0], s[1]])).ok_or_else(|| "levels.bin: short".to_string())
}

fn u32_at(b: &[u8], o: usize) -> Result<u32, String> {
    b.get(o..o + 4).map(|s| u32::from_le_bytes([s[0], s[1], s[2], s[3]])).ok_or_else(|| "levels.bin: short".to_string())
}

/// a render vertex's skin cut for a level: fingers folded into the hands (if `fold`), the `keep` heaviest, renormalised
fn cut(bones: &[u8], weights: &[f32], fold: bool, keep: usize) -> ([u8; SLOTS], [f32; SLOTS]) {
    let mut acc: [(u8, f32); 8] = [(0, 0.0); 8];
    let mut n = 0;
    for (&b, &w) in bones.iter().zip(weights) {
        if w <= 0.0 {
            continue;
        }
        let b = if !fold || b < FINGERS_L { b } else if b < FINGERS_R { HAND_L } else { HAND_R };
        match acc[..n].iter_mut().find(|(x, _)| *x == b) {
            Some(e) => e.1 += w,
            None => {
                acc[n] = (b, w);
                n += 1;
            }
        }
    }
    // heaviest first; ties by the lower bone, so the cut is the same everywhere
    let a = &mut acc[..n];
    a.sort_by(|x, y| y.1.partial_cmp(&x.1).unwrap_or(std::cmp::Ordering::Equal).then(x.0.cmp(&y.0)));
    let k = n.min(keep).max(1);
    let total: f32 = a.iter().take(k).map(|e| e.1).sum();
    let (mut bi, mut bw) = ([0u8; SLOTS], [0f32; SLOTS]);
    for (j, e) in a.iter().take(k).enumerate() {
        bi[j] = e.0;
        bw[j] = if total > 0.0 { e.1 / total } else if j == 0 { 1.0 } else { 0.0 };
    }
    if n == 0 {
        bw[0] = 1.0;
    }
    (bi, bw)
}

/// area-weighted normals from a mesh's own triangles (unnormalised cross products summed in index order, then made
/// unit; a vertex on no triangle gets +Y)
pub fn own_normals(position: &[f32], index: &[u32], out: &mut [f32]) {
    out.iter_mut().for_each(|x| *x = 0.0);
    for t in index.chunks_exact(3) {
        let p = |k: u32| [position[3 * k as usize], position[3 * k as usize + 1], position[3 * k as usize + 2]];
        let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
        let (u, v) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for &k in t {
            for i in 0..3 {
                out[3 * k as usize + i] += n[i];
            }
        }
    }
    for n in out.chunks_exact_mut(3) {
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
        if l > 0.0 {
            n.iter_mut().for_each(|x| *x /= l);
        } else {
            n.copy_from_slice(&[0.0, 1.0, 0.0]);
        }
    }
}

impl Levels {
    /// parse levels.bin against the bake's topology (`parts`: each face part's first vertex in the topology's sources,
    /// after the body's, and its vertex count) and the street skin per render vertex (RENDER_INFLUENCES each)
    pub fn load(bytes: &[u8], topo: &Topology, n_body: usize, parts: &[(u32, u32)], skin_index: &[u8], skin_weight: &[f32]) -> Result<Levels, String> {
        if bytes.len() < 12 || &bytes[..4] != MAGIC {
            return Err("levels.bin: not HLVL".into());
        }
        if u16_at(bytes, 4)? != VERSION {
            return Err(format!("levels.bin: version {}, not {VERSION}", u16_at(bytes, 4)?));
        }
        let (n_levels, n_parts) = (u16_at(bytes, 6)? as usize, u16_at(bytes, 8)? as usize);
        if n_levels != NAMES.len() {
            return Err(format!("levels.bin: {n_levels} levels, not {}", NAMES.len()));
        }
        if n_parts != parts.len() {
            return Err(format!("levels.bin: made for {n_parts} face parts; the pack has {}", parts.len()));
        }
        let n_src = n_body + parts.iter().map(|p| p.1 as usize).sum::<usize>();
        if skin_index.len() < RENDER_INFLUENCES * topo.src.len() || skin_weight.len() < RENDER_INFLUENCES * topo.src.len() {
            return Err("levels: no street skin for the render vertices (load the rig first)".into());
        }
        // (source, uv) → render vertex: per source, its render vertices by UV, as the topology numbered them
        let mut first: Vec<Vec<(u32, u32)>> = vec![Vec::new(); n_src];
        for (r, (&s, &t)) in topo.src.iter().zip(&topo.uv_of).enumerate() {
            first[s as usize].push((t, r as u32));
        }
        let vertices_of = |part: u16| -> Result<(u32, u32), String> {
            if part == NONE {
                return Ok((0, n_body as u32));
            }
            parts.get(part as usize).copied().ok_or_else(|| format!("levels.bin: no face part {part}"))
        };
        let mut o = 12;
        let mut levels = Vec::with_capacity(n_levels);
        for (li, name) in NAMES.iter().enumerate() {
            let n_groups = u16_at(bytes, o)? as usize;
            o += 4;
            // (the level's shape and skin are the pack's: one copy a worker, shared by every person forked there, Rc; its
            // bake's buffers are each person's)
            let (mut render, mut index, mut groups, mut has_uv) = (Vec::new(), Vec::new(), Vec::new(), true);
            for _ in 0..n_groups {
                let part = u16_at(bytes, o)?;
                let (n, t) = (u32_at(bytes, o + 4)? as usize, u32_at(bytes, o + 8)? as usize);
                o += 12;
                let (base, count) = vertices_of(part)?;
                let at = render.len() as u32;
                for i in 0..n {
                    let v = u16_at(bytes, o + 2 * i)? as u32;
                    let uv = u16_at(bytes, o + 2 * (n + i))?;
                    if v >= count {
                        return Err(format!("levels.bin: {name}: vertex {v} past its group's {count}"));
                    }
                    let list = &first[(base + v) as usize];
                    let r = if uv == NONE {
                        has_uv = false;
                        list.first().map(|e| e.1)
                    } else {
                        list.iter().find(|e| e.0 == uv as u32).map(|e| e.1)
                    };
                    render.push(r.ok_or_else(|| format!("levels.bin: {name}: vertex {v} (UV {uv}) is no render vertex"))?);
                }
                o += 4 * n;
                let first_index = index.len() as u32;
                for i in 0..3 * t {
                    let k = u16_at(bytes, o + 2 * i)? as u32;
                    if k as usize >= n {
                        return Err(format!("levels.bin: {name}: a triangle past its group's {n} vertices"));
                    }
                    index.push(at + k);
                }
                o += 6 * t;
                o += (4 - o % 4) % 4;
                groups.push(Group { part, first: first_index, count: 3 * t as u32 });
            }
            let m = render.len();
            let (mut si, mut sw) = (Vec::with_capacity(SLOTS * m), Vec::with_capacity(SLOTS * m));
            for &r in &render {
                let r = r as usize * RENDER_INFLUENCES;
                let (bi, bw) = cut(&skin_index[r..r + RENDER_INFLUENCES], &skin_weight[r..r + RENDER_INFLUENCES], FOLD[li], INFLUENCES[li]);
                si.extend_from_slice(&bi);
                sw.extend_from_slice(&bw);
            }
            levels.push(Level {
                name,
                render: Rc::new(render),
                index: Rc::new(index),
                groups: Rc::new(groups),
                uv: has_uv,
                skin_index: Rc::new(si),
                skin_weight: Rc::new(sw),
                position: vec![0.0; 3 * m],
                normal: vec![0.0; 3 * m],
                tangent: if has_uv { vec![0.0; 4 * m] } else { Vec::new() },
            });
        }
        Ok(Levels { levels })
    }

    /// gather every level from a bake (3, 3 and 4 floats a render vertex); the determinism hash
    pub fn bake(&mut self, position: &[f32], normal: &[f32], tangent: &[f32]) -> u32 {
        let mut h = 0x4C56_4C31u32;
        for (li, lv) in self.levels.iter_mut().enumerate() {
            for (i, &r) in lv.render.iter().enumerate() {
                let r = r as usize;
                lv.position[3 * i..3 * i + 3].copy_from_slice(&position[3 * r..3 * r + 3]);
                if !OWN_NORMALS[li] {
                    lv.normal[3 * i..3 * i + 3].copy_from_slice(&normal[3 * r..3 * r + 3]);
                }
                if lv.uv {
                    lv.tangent[4 * i..4 * i + 4].copy_from_slice(&tangent[4 * r..4 * r + 4]);
                }
            }
            if OWN_NORMALS[li] {
                own_normals(&lv.position, &lv.index, &mut lv.normal);
            }
            for x in lv.position.iter().step_by(7) {
                h = crate::hash32(h ^ x.to_bits());
            }
        }
        h
    }

    pub fn triangles(&self, l: usize) -> usize {
        self.levels[l].index.len() / 3
    }
}
