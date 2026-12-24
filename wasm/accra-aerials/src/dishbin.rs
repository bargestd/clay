//! Kobina's dish models as the page draws them: read from public/textures/dishes.bin (tools/aerials/dishes.py: each
//! model's near level, its middle level's extras and its far level) and dishmid.bin (tools/aerials/dishmid.py: the
//! middle level's parts made by his remesher), a level's arrays at a time, once a page (src/render/aerials.ts).
//!
//! A vertex: position, normal, uv, its texture layer and flags (dishes.py: 1 head, 2 post, 4 foot, 8 mesh, 16 far), and
//! its model's pivot (the head turns about it). The middle level's layers are dishmid's array's (its parts 0-4, then
//! the steel 5 and the paint 6), the others the near array's.

#[derive(Default)]
pub struct DishMesh {
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub uv: Vec<f32>,
    /// layer, flags a vertex
    pub lf: Vec<u8>,
    /// the model's pivot a vertex
    pub piv: Vec<f32>,
    pub idx: Vec<u32>,
}

fn u32_at(b: &[u8], o: usize) -> u32 { u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) }
fn f32_at(b: &[u8], o: usize) -> f32 { f32::from_bits(u32_at(b, o)) }
fn u16_at(b: &[u8], o: usize) -> u16 { u16::from_le_bytes([b[o], b[o + 1]]) }
fn pad4(o: usize) -> usize { (o + 3) & !3 }

impl DishMesh {
    fn push(&mut self, p: [f32; 3], n: [f32; 3], uv: [f32; 2], layer: u8, flags: u8, piv: [f32; 3]) {
        self.pos.extend_from_slice(&p);
        self.nrm.extend_from_slice(&n);
        self.uv.extend_from_slice(&uv);
        self.lf.extend_from_slice(&[layer, flags]);
        self.piv.extend_from_slice(&piv);
    }
}

/// dishes.bin's model `model` (its order: 0 white, 1 blue, 2 mesh): its pivot and its three blocks (near, middle
/// extras, far) as (vertices' offset, count, indices' offset, count)
fn blocks(bin: &[u8], model: usize) -> Option<([f32; 3], [(usize, usize, usize, usize); 3])> {
    if bin.len() < 8 || &bin[0..4] != b"DSH1" { return None; }
    let models = u32_at(bin, 4) as usize;
    if model >= models { return None; }
    let head = 8;
    let mut o = head + models * 36;
    for m in 0..models {
        let h = head + m * 36;
        let piv = [f32_at(bin, h), f32_at(bin, h + 4), f32_at(bin, h + 8)];
        let mut out = [(0, 0, 0, 0); 3];
        for (l, slot) in out.iter_mut().enumerate() {
            let (nv, ni) = (u32_at(bin, h + 12 + l * 8) as usize, u32_at(bin, h + 16 + l * 8) as usize);
            let vo = o;
            o += nv * 36;
            let io = o;
            o = pad4(o + ni * 2);
            *slot = (vo, nv, io, ni);
        }
        if o > bin.len() { return None; }
        if m == model { return Some((piv, out)); }
    }
    None
}

fn append_block(m: &mut DishMesh, bin: &[u8], b: (usize, usize, usize, usize), piv: [f32; 3], layer_of: Option<u8>) {
    let base = (m.pos.len() / 3) as u32;
    let (vo, nv, io, ni) = b;
    for i in 0..nv {
        let o = vo + i * 36;
        let f = |k: usize| f32_at(bin, o + k * 4);
        m.push([f(0), f(1), f(2)], [f(3), f(4), f(5)], [f(6), f(7)], layer_of.unwrap_or(bin[o + 32]), bin[o + 33], piv);
    }
    for i in 0..ni { m.idx.push(base + u16_at(bin, io + i * 2) as u32); }
}

/// a level (0 near, 1 middle, 2 far) of dishes.bin's model `model`; the middle level takes its parts from `mid`
pub fn level(bin: &[u8], mid: &[u8], model: usize, level: usize) -> DishMesh {
    let mut m = DishMesh::default();
    let Some((piv, bl)) = blocks(bin, model) else { return m };
    if level != 1 {
        append_block(&mut m, bin, bl[if level == 0 { 0 } else { 2 }], piv, None);
        return m;
    }
    // the remesher's parts of this model: float32 position, normal, uv a vertex; its part's index is its layer
    if mid.len() >= 8 && &mid[0..4] == b"DSM1" {
        let parts = u32_at(mid, 4) as usize;
        let mut o = 8 + parts * 20;
        for k in 0..parts {
            let h = 8 + k * 20;
            let (pm, flags, layer, nv, ni) = (u32_at(mid, h) as usize, u32_at(mid, h + 4) as u8, u32_at(mid, h + 8) as u8, u32_at(mid, h + 12) as usize, u32_at(mid, h + 16) as usize);
            let (vo, io) = (o, o + nv * 32);
            o = pad4(io + ni * 2);
            if o > mid.len() { break; }
            if pm != model { continue; }
            let base = (m.pos.len() / 3) as u32;
            for i in 0..nv {
                let q = vo + i * 32;
                let f = |j: usize| f32_at(mid, q + j * 4);
                m.push([f(0), f(1), f(2)], [f(3), f(4), f(5)], [f(6), f(7)], layer, flags, piv);
            }
            for i in 0..ni { m.idx.push(base + u16_at(mid, io + i * 2) as u32); }
        }
    }
    append_block(&mut m, bin, bl[1], piv, None);
    m
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_built_files() {
        let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/textures/");
        let (Ok(bin), Ok(mid)) = (std::fs::read(format!("{root}dishes.bin")), std::fs::read(format!("{root}dishmid.bin"))) else {
            eprintln!("dishes.bin or dishmid.bin not built: skipped");
            return;
        };
        for model in 0..3 {
            for l in 0..3 {
                let m = level(&bin, &mid, model, l);
                let n = m.pos.len() / 3;
                assert!(n > 0 && m.idx.len() % 3 == 0, "{model} {l}");
                assert!(m.idx.iter().all(|&i| (i as usize) < n));
                assert_eq!(m.lf.len(), n * 2);
                assert!(m.pos.iter().chain(m.uv.iter()).all(|x| x.is_finite()));
                // the far level all far, the others none
                assert!(m.lf.chunks_exact(2).all(|v| (v[1] & 16 != 0) == (l == 2)), "{model} {l}");
                if l == 1 { assert!(m.lf.chunks_exact(2).all(|v| v[0] <= 6)); }
                eprintln!("model {model} level {l}: {n} vertices, {} triangles", m.idx.len() / 3);
            }
        }
    }
}
