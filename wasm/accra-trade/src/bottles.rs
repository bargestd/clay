//! The meshes every bottle is drawn on (src/render/tradeBottles.ts): a grid for its wall, half round it on the side towards the
//! eye, and one for its top, which is its cap, or an open glass's rim, inside and drink. No drink's shape is in them. The vertex
//! shader bends them by the drinks' table, where each has rings of its own for each size of mesh (tools/trade/bottles/rings.py),
//! so a few hundred triangles have a tot glass's outline as true as a water bottle's.
use wasm_bindgen::prelude::*;

/// a mesh's sizes (tradeBottles.json `meshes`, four numbers each): columns round the wall, rings along it, columns round its top,
/// rings along that
const SIZES: usize = 4;
/// trade_bottles.bin's first bytes: BTL2, the drinks, the table's width, the shape's, the rings' width, the meshes
const HEAD: usize = 24;
/// the light a round one gathers, in the same file: texels of 8 bytes
const GATHER: usize = 128 * 128 * 8;

/// its two grids: columns, rings, and where its rings begin among all the meshes'
fn grids(sizes: &[u32], k: usize) -> [(u32, u32, u32); 2] {
    let before = |c: usize| sizes.chunks_exact(SIZES).take(k).map(|m| m[c]).sum::<u32>();
    let m = &sizes[k * SIZES..(k + 1) * SIZES];
    [(m[0], m[1], before(1)), (m[2], m[3], before(3))]
}

/// its vertices: which column (0 the one towards the eye, whole numbers either way), which ring (of all the meshes' together), and
/// packed in one: 1 for the top's · 4 x the mesh · 64 x how many columns there are each side of the middle
#[wasm_bindgen]
pub fn bottle_points(sizes: &[u32], k: usize) -> Vec<f32> {
    let g = grids(sizes, k);
    let mut out = Vec::with_capacity(g.iter().map(|&(m, r, _)| (m * r * 3) as usize).sum());
    for (part, (m, rings, first)) in g.into_iter().enumerate() {
        let half = m as i32 / 2;
        let what = (part + 4 * k) as f32 + 64.0 * half as f32;
        for r in 0..rings {
            (-half..=half).for_each(|c| out.extend_from_slice(&[c as f32, (first + r) as f32, what]));
        }
    }
    out
}

/// its triangles, the wall's first: it hides most of the rest
#[wasm_bindgen]
pub fn bottle_faces(sizes: &[u32], k: usize) -> Vec<u16> {
    let g = grids(sizes, k);
    let mut out = Vec::with_capacity(g.iter().map(|&(m, r, _)| ((m - 1) * (r - 1) * 6) as usize).sum());
    let mut base = 0;
    for (m, rings, _) in g {
        for r in 0..rings - 1 {
            strip(&mut out, base + r * m, m);
        }
        base += rings * m;
    }
    out
}

/// two rows of `m` corners each, one after the other from `a` on, joined. Every triangle's last corner is one of the first row's: what
/// the shader hands on flat comes from there, and says between which two rings the face runs
fn strip(out: &mut Vec<u16>, a: u32, m: u32) {
    for a in a..a + m - 1 {
        out.extend([a, a + m, a + 1, a + m, a + m + 1, a + 1].map(|i| i as u16));
    }
}

/// half a mug's handle (part 4): how far round the half towards the eye 0..1, how far up it; the vertex shader bends it by its
/// row's bow
#[wasm_bindgen]
pub fn handle_points(along: u32, round: u32) -> Vec<f32> {
    (0..=along).flat_map(|r| (0..=round).flat_map(move |s| [s as f32 / round as f32, r as f32 / along as f32, 4.0])).collect()
}

/// its triangles
#[wasm_bindgen]
pub fn handle_faces(along: u32, round: u32) -> Vec<u16> {
    let mut out = Vec::with_capacity((along * round * 6) as usize);
    (0..along).for_each(|r| strip(&mut out, r * (round + 1), round + 1));
    out
}

/// trade_bottles.bin (tools/trade/bottles/pack.py), its parts found
struct File<'a> {
    bytes: &'a [u8],
    rows: usize,
    w: usize,
    s: usize,
    wide: usize,
    meshes: usize,
}
impl<'a> File<'a> {
    fn new(bytes: &'a [u8]) -> Option<Self> {
        let n = |i: usize| bytes.get(4 + i * 4..8 + i * 4).map(|b| u32::from_le_bytes(b.try_into().unwrap()) as usize);
        let f = File { bytes, rows: n(0)?, w: n(1)?, s: n(2)?, wide: n(3)?, meshes: n(4)? };
        (&bytes[..4] == b"BTL2" && bytes.len() == f.needs_at() + f.rows * f.meshes * 12).then_some(f)
    }
    fn table(&self) -> usize {
        self.rows * 3 * self.w * 16
    }
    fn rings_at(&self) -> usize {
        HEAD + self.table() + self.rows * 2 * self.s * 8 + GATHER
    }
    fn needs_at(&self) -> usize {
        self.rings_at() + self.rows * self.wide * 4
    }
    fn floats(&self, at: usize, n: usize) -> impl Iterator<Item = f32> + 'a {
        self.bytes[at..at + n * 4].chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap()))
    }
}

/// a rise from its byte: how much a face leans to the sky, q / (1 + |q|) as rings.py wrote it
fn rise(b: u8) -> f32 {
    let t = (b as f32 - 128.0) / 127.0;
    t / (1.0 - t.abs()).max(1e-3)
}

/// the drinks' table as the shader reads it, four floats a texel: the file's own rows, then for each drink the rows its rings take.
/// A mesh's head: steps, columns on them each side, a cork's steps, flags (rings.py) · a wall's ring: how far along
/// the outline, the least and the greatest rise of its faces, the outline's sample · a top's ring: how far along, 1 a hem, 0, its part
#[wasm_bindgen]
pub fn bottle_table(file: &[u8]) -> Vec<f32> {
    let Some(f) = File::new(file) else { return Vec::new() };
    let rows = f.wide.div_ceil(f.w);
    let mut out = Vec::with_capacity(f.rows * (3 + rows) * f.w * 4);
    out.extend(f.floats(HEAD, f.table() / 4));
    let (samples, caps) = (f.w as f32 - 1.0, 31.0);
    for bytes in file[f.rings_at()..f.needs_at()].chunks_exact(f.wide * 4) {
        for (i, b) in bytes.chunks_exact(4).enumerate() {
            let n = |c: usize| b[c] as f32;
            out.extend_from_slice(&if i < f.meshes {
                [n(0), n(1), n(2), n(3)]
            } else if b[3] == 255 {
                [n(0) / samples, rise(b[1]), rise(b[2]), n(0)]
            } else {
                [n(0) / if b[3] == 1 { caps } else { 255.0 }, n(1) / 255.0, 0.0, n(3)]
            });
        }
        out.resize(out.len() + (rows * f.w - f.wide) * 4, 0.0);
    }
    out
}

/// each drink's height (m), then from how many metres each mesh is good enough for it, its cap on, then off
#[wasm_bindgen]
pub fn bottle_needs(file: &[u8]) -> Vec<f32> {
    let Some(f) = File::new(file) else { return Vec::new() };
    let need: Vec<f32> = f.floats(f.needs_at(), f.rows * f.meshes * 3).collect();
    need.chunks_exact(f.meshes * 3).enumerate().flat_map(|(r, n)| f.floats(HEAD + r * 3 * f.w * 16, 1).chain(n.iter().copied())).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file() -> Vec<u8> {
        std::fs::read("../../public/textures/trade_bottles.bin").unwrap()
    }
    fn sizes() -> Vec<u32> {
        let json = std::fs::read_to_string("../../src/render/tradeBottles.json").unwrap();
        let from = json.find("\"meshes\"").unwrap();
        let to = from + json[from..].find("]]").unwrap();
        json[from..to].split(|c: char| !c.is_ascii_digit()).filter(|s| !s.is_empty()).map(|s| s.parse().unwrap()).collect()
    }

    #[test]
    fn every_face_has_its_corners() {
        let s = sizes();
        assert!(s.len() % SIZES == 0 && s.len() >= 5 * SIZES);
        let mut last = u32::MAX;
        for k in 0..s.len() / SIZES {
            let (p, f) = (bottle_points(&s, k), bottle_faces(&s, k));
            let m = &s[k * SIZES..];
            // (a column in the middle, as many each side of it; the top's in quarters: one stands where the round turns away)
            assert!(m[0] % 2 == 1 && m[2] % 4 == 1);
            assert_eq!(f.iter().map(|&i| i as usize).max(), Some(p.len() / 3 - 1));
            let tris = f.len() as u32 / 3;
            assert_eq!(tris, 2 * ((m[0] - 1) * (m[1] - 1) + (m[2] - 1) * (m[3] - 1)));
            assert!(tris < last);
            last = tris;
            // (what is packed comes apart again)
            assert!(p.chunks_exact(3).all(|v| { let z = v[2] as u32; (z >> 2 & 15) as usize == k && v[0].abs() <= (z >> 6) as f32 && z & 3 < 2 }));
        }
        assert_eq!(handle_faces(24, 6).iter().map(|&i| i as usize).max(), Some(handle_points(24, 6).len() / 3 - 1));
    }

    #[test]
    fn each_drink_has_its_rings() {
        let (bytes, s) = (file(), sizes());
        let f = File::new(&bytes).unwrap();
        let (table, meshes) = (bottle_table(&bytes), s.len() / SIZES);
        let (rows, walls, tops) = (f.wide.div_ceil(f.w), s.chunks_exact(4).map(|m| m[1] as usize).sum::<usize>(), s.chunks_exact(4).map(|m| m[3] as usize).sum::<usize>());
        assert_eq!((f.meshes, f.wide), (meshes, meshes + 4 * walls + 2 * tops));
        assert_eq!(table.len(), f.rows * (3 + rows) * f.w * 4);
        for r in 0..f.rows {
            let at = |i: usize| &table[((f.rows * 3 + r * rows) * f.w + i) * 4..][..4];
            // (the wall's run up its outline, and none past its end; the least rise is no more than the greatest)
            for set in 0..4 {
                let mut i = meshes + set * walls;
                for m in s.chunks_exact(4) {
                    let rings: Vec<&[f32]> = (0..m[1] as usize).map(|j| at(i + j)).collect();
                    assert!(rings.windows(2).all(|w| w[0][0] <= w[1][0]) && rings[rings.len() - 1][0] > rings[0][0] && rings.iter().all(|g| g[0] <= 1.0 && g[1] <= g[2] && g[3] == (g[0] * 127.0).round()));
                    i += m[1] as usize;
                }
            }
            // (a top's go from part to part in order)
            for set in 0..2 {
                let mut i = meshes + 4 * walls + set * tops;
                for m in s.chunks_exact(4) {
                    let rings: Vec<&[f32]> = (0..m[3] as usize).map(|j| at(i + j)).collect();
                    assert!(rings.windows(2).all(|w| w[0][3] < w[1][3] || w[0][3] == w[1][3] && w[0][0] <= w[1][0]) && rings.iter().all(|g| g[0] <= 1.0 && g[3] <= 3.0));
                    i += m[3] as usize;
                }
            }
        }
        // (each mesh serves from further off than the finer one before it)
        for n in bottle_needs(&bytes).chunks_exact(1 + 3 * meshes) {
            // (a dispenser's bottle is far larger than one to drink from, and its finest mesh gives out as much sooner)
            assert!(n[0] > 0.0 && n[0] < 0.6);
            for (k, on) in n[1..].chunks_exact(meshes).enumerate() {
                assert!(on[0] < if k < 2 { 1.5 } else { 2.0 } * (n[0] / 0.25).max(1.0) && on.windows(2).all(|w| w[0] <= w[1] + 1e-3), "{on:?}");
            }
        }
        assert!(bottle_table(&bytes[..100]).is_empty());
    }
}
