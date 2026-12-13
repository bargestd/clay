//! The body contract as the Wardrobe reads it (PROMPT §5; Phase A): the body cage (HCAG v1, from
//! tools/human/wardrobe/cage.py), the region labels (contract.bin, HCON v1) and the landmarks (contract.json). Every
//! one is defined on the universal topology, so it holds on any body: a body's cage is its bake gathered at the cage's
//! vertices, and a landmark is a base triangle and its barycentrics.

use crate::json::{self, Json};

/// BODY_REGIONS (src/human/contract.ts), in label order
pub const REGIONS: [&str; 18] = [
    "scalp", "face", "neck", "torso", "upperArm.L", "upperArm.R", "forearm.L", "forearm.R", "hand.L", "hand.R", "thigh.L", "thigh.R", "shin.L", "shin.R", "foot.L", "foot.R", "toes.L", "toes.R",
];

pub fn region_index(name: &str) -> Option<u8> {
    REGIONS.iter().position(|r| *r == name).map(|i| i as u8)
}

fn u16_at(b: &[u8], o: usize) -> u16 {
    u16::from_le_bytes([b[o], b[o + 1]])
}
fn u32_at(b: &[u8], o: usize) -> u32 {
    u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]])
}
const fn pad4(x: usize) -> usize {
    (x + 3) & !3
}

/// the body cage: its vertices (base vertex ids), triangles, each base vertex's cage triangle and barycentrics on the
/// rest body, and each cage triangle's region
#[derive(Clone, Debug, PartialEq)]
pub struct Cage {
    pub base_vertices: usize,
    pub base_check: u32,
    pub vertex: Vec<u16>,
    pub tris: Vec<[u32; 3]>,
    pub map_tri: Vec<u16>,
    /// barycentrics on the map triangle's corners (a, b; c = 1 - a - b)
    pub map_a: Vec<f32>,
    pub map_b: Vec<f32>,
    pub region: Vec<u8>,
}

impl Cage {
    pub fn read(b: &[u8]) -> Result<Cage, String> {
        if b.len() < 24 || &b[0..4] != b"HCAG" {
            return Err("cage.bin: not HCAG".into());
        }
        if u16_at(b, 4) != 1 {
            return Err(format!("cage.bin: HCAG v{}, this reads v1", u16_at(b, 4)));
        }
        let (n, check, cv, ct) = (u32_at(b, 8) as usize, u32_at(b, 12), u32_at(b, 16) as usize, u32_at(b, 20) as usize);
        let mut at = 24;
        let mut take16 = |len: usize| -> Result<Vec<u16>, String> {
            if at + 2 * len > b.len() {
                return Err("cage.bin: cut short".into());
            }
            let v = (0..len).map(|j| u16_at(b, at + 2 * j)).collect();
            at = pad4(at + 2 * len);
            Ok(v)
        };
        let vertex = take16(cv)?;
        let flat = take16(3 * ct)?;
        let map_tri = take16(n)?;
        let qa = take16(n)?;
        let qb = take16(n)?;
        if at + ct > b.len() {
            return Err("cage.bin: cut short".into());
        }
        let region = b[at..at + ct].to_vec();
        if pad4(at + ct) != b.len() {
            return Err("cage.bin: its sections do not fill it".into());
        }
        let tris: Vec<[u32; 3]> = flat.chunks_exact(3).map(|t| [t[0] as u32, t[1] as u32, t[2] as u32]).collect();
        if tris.iter().any(|t| t.iter().any(|&x| x as usize >= cv)) || map_tri.iter().any(|&t| t as usize >= ct) || vertex.iter().any(|&v| v as usize >= n) {
            return Err("cage.bin: an index is out of range".into());
        }
        Ok(Cage { base_vertices: n, base_check: check, vertex, tris, map_tri, map_a: qa.iter().map(|&x| x as f32 / 65535.0).collect(), map_b: qb.iter().map(|&x| x as f32 / 65535.0).collect(), region })
    }

    pub fn vertices(&self) -> usize {
        self.vertex.len()
    }

    /// a body's cage: its positions (base topology, 3 a vertex) gathered at the cage's vertices
    pub fn gather(&self, pos: &[f32], out: &mut Vec<f32>) {
        out.clear();
        out.reserve(3 * self.vertex.len());
        for &v in &self.vertex {
            let v = v as usize * 3;
            out.extend_from_slice(&pos[v..v + 3]);
        }
    }
}

/// a landmark: a base triangle and its barycentrics
#[derive(Clone, Debug, PartialEq)]
pub struct Landmark {
    pub name: String,
    pub tri: [u32; 3],
    pub bary: [f32; 3],
}

/// the region labels and the landmarks
#[derive(Clone, Debug, PartialEq)]
pub struct Contract {
    pub labels: Vec<u8>,
    pub landmarks: Vec<Landmark>,
    pub base_check: u32,
}

impl Contract {
    pub fn read(json_text: &str, bin: &[u8]) -> Result<Contract, String> {
        let j = json::parse(json_text).map_err(|e| format!("contract.json: {} at {}", e.what, e.at))?;
        let check = j.get("base").and_then(|b| b.get("check")).and_then(Json::num).ok_or("contract.json: no base check")? as u32;
        if bin.len() < 16 || &bin[0..4] != b"HCON" {
            return Err("contract.bin: not HCON".into());
        }
        let n = u32_at(bin, 8) as usize;
        if u32_at(bin, 12) != check {
            return Err("contract.bin: made for another base mesh".into());
        }
        if bin.len() < 16 + n {
            return Err("contract.bin: cut short".into());
        }
        let labels = bin[16..16 + n].to_vec();
        let mut landmarks = Vec::new();
        for (name, l) in j.get("landmarks").and_then(Json::obj).ok_or("contract.json: no landmarks")? {
            let t = l.get("tri").and_then(Json::arr).ok_or("contract.json: a landmark without a triangle")?;
            let b = l.get("bary").and_then(Json::arr).ok_or("contract.json: a landmark without barycentrics")?;
            let g = |a: &[Json], i: usize| a.get(i).and_then(Json::num).unwrap_or(0.0);
            landmarks.push(Landmark { name: name.clone(), tri: [g(t, 0) as u32, g(t, 1) as u32, g(t, 2) as u32], bary: [g(b, 0) as f32, g(b, 1) as f32, g(b, 2) as f32] });
        }
        Ok(Contract { labels, landmarks, base_check: check })
    }

    pub fn landmark(&self, name: &str) -> Option<&Landmark> {
        self.landmarks.iter().find(|l| l.name == name)
    }

    /// a landmark's place on a body (base topology positions)
    pub fn landmark_at(&self, name: &str, pos: &[f32]) -> Option<[f32; 3]> {
        let l = self.landmark(name)?;
        let mut p = [0.0f32; 3];
        for c in 0..3 {
            let v = l.tri[c] as usize * 3;
            for (a, x) in p.iter_mut().enumerate() {
                *x += l.bary[c] * pos[v + a];
            }
        }
        Some(p)
    }

    /// an opening's centre (registry.json `openings[].at`): its landmarks' weighted mean
    pub fn point_at(&self, at: &[(String, f32)], pos: &[f32]) -> Option<[f32; 3]> {
        let mut p = [0.0f32; 3];
        let mut w = 0.0f32;
        for (name, k) in at {
            let q = self.landmark_at(name, pos)?;
            for a in 0..3 {
                p[a] += k * q[a];
            }
            w += k;
        }
        if w <= 0.0 {
            return None;
        }
        Some([p[0] / w, p[1] / w, p[2] / w])
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub const PACK: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/data/v1/npc/human/");

    pub fn read(f: &str) -> Vec<u8> {
        std::fs::read(format!("{PACK}{f}")).unwrap_or_else(|e| panic!("{PACK}{f}: {e}"))
    }

    #[test]
    fn the_cage_is_read_and_every_vertex_is_a_base_vertex() {
        let c = Cage::read(&read("cage.bin")).unwrap();
        assert_eq!(c.base_vertices, 13380);
        assert!((1000..=2000).contains(&c.vertices()), "{} cage vertices (§5: about 1-2k)", c.vertices());
        // every cage vertex once, and every one used by a triangle
        let mut seen = vec![false; c.base_vertices];
        for &v in &c.vertex {
            assert!(!seen[v as usize]);
            seen[v as usize] = true;
        }
        let mut used = vec![false; c.vertices()];
        for t in &c.tris {
            for &x in t {
                used[x as usize] = true;
            }
        }
        assert!(used.iter().all(|&u| u));
        // the map's barycentrics are on their triangles
        for v in 0..c.base_vertices {
            assert!(c.map_a[v] + c.map_b[v] <= 1.0 + 2e-5, "{v}");
        }
        let con = Contract::read(&String::from_utf8(read("contract.json")).unwrap(), &read("contract.bin")).unwrap();
        assert_eq!(con.base_check, c.base_check);
        assert_eq!(con.landmarks.len(), 37);
        assert!(c.region.iter().all(|&r| (r as usize) < REGIONS.len()));
    }
}
