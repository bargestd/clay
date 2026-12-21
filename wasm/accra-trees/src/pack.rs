//! The game's model container (ACR1: a JSON header, then 8-byte aligned sections), in the layout
//! src/render/vegetation.ts basePart() reads: positions int16 in 1/1024 m with a fourth value (a card's rank), normals
//! as bytes, a card's centre, uv, and four bytes of per-vertex data.
use crate::mesh::Mesh;

pub const UNIT: f32 = 1024.0;

pub enum Data { I16(Vec<i16>), I8(Vec<i8>), U8(Vec<u8>), U16(Vec<u16>), U32(Vec<u32>), F32(Vec<f32>) }

pub struct Container { pub sections: Vec<(String, Data)> }

fn i16q(v: f32) -> i16 { (v * UNIT).round().clamp(-32767.0, 32767.0) as i16 }
fn i8q(v: f32) -> i8 { (v * 127.0).round().clamp(-127.0, 127.0) as i8 }
fn u8q(v: f32) -> u8 { (v * 255.0).round().clamp(0.0, 255.0) as u8 }

impl Container {
    pub fn new() -> Container { Container { sections: Vec::new() } }
    fn put(&mut self, k: String, d: Data) { self.sections.push((k, d)); }

    fn pn(&mut self, key: &str, m: &Mesh, w: impl Fn(usize) -> i16) {
        let mut p = Vec::with_capacity(m.pos.len() * 4);
        let mut n = Vec::with_capacity(m.pos.len() * 4);
        for (i, v) in m.pos.iter().enumerate() {
            p.extend_from_slice(&[i16q(v.x), i16q(v.y), i16q(v.z), w(i)]);
            let q = m.nrm[i];
            n.extend_from_slice(&[i8q(q.x), i8q(q.y), i8q(q.z), 0]);
        }
        self.put(format!("{key}_pos"), Data::I16(p));
        self.put(format!("{key}_nrm"), Data::I8(n));
    }
    /** 16-bit indices, or 32-bit over 65,535 vertices (the meshes merged by `concat`) */
    fn idx(&mut self, key: &str, m: &Mesh) {
        if m.pos.len() > 65535 { self.put(format!("{key}_idx"), Data::U32(m.idx.clone())); return; }
        self.put(format!("{key}_idx"), Data::U16(m.idx.iter().map(|&i| i as u16).collect()));
    }
    fn uv(&mut self, key: &str, m: &Mesh) { self.put(format!("{key}_uv"), Data::F32(m.uv.iter().flat_map(|u| [u[0], u[1]]).collect())); }

    /** a card crown: rank in w, centre and (a palm frond's) the way to its attachment's x and z as two signed bytes,
     *  uv, leaf bytes (exposure / 4, variation, limb, the way to its attachment's y as a signed byte) */
    pub fn cards(&mut self, key: &str, m: &Mesh) {
        self.pn(key, m, |i| (m.rank[i] * 32767.0).round() as i16);
        let piv = |i: usize| m.piv.get(i).copied().unwrap_or([0; 3]);
        let c: Vec<i16> = m.card.iter().enumerate().flat_map(|(i, v)| {
            let d = piv(i);
            [i16q(v.x), i16q(v.y), i16q(v.z), (((d[0] as u8 as u16) << 8) | d[2] as u8 as u16) as i16]
        }).collect();
        self.put(format!("{key}_card"), Data::I16(c));
        self.uv(key, m);
        let l: Vec<u8> = m.a.iter().enumerate().flat_map(|(i, a)| [u8q(a[0] / 4.0), u8q(a[1]), a[2] as u8, piv(i)[1] as u8]).collect();
        self.put(format!("{key}_leaf"), Data::U8(l));
        self.idx(key, m);
    }
    /** a bark tube: uv, occlusion bytes (occlusion, the tiles round it (the bark's anti-tiling wraps on it), 0, limb) */
    pub fn tube(&mut self, key: &str, m: &Mesh) {
        self.pn(key, m, |_| 0);
        self.uv(key, m);
        // (occlusion, wraps, the bark's grain (255: in rings round the tube, wraps + 0.5: palm.rs `ringed`), limb)
        let a: Vec<u8> = m.a.iter().flat_map(|a| [u8q(a[0]), a[2].min(255.0) as u8, if a[2].fract() >= 0.25 { 255 } else { 0 }, a[1] as u8]).collect();
        self.put(format!("{key}_ao"), Data::U8(a));
        self.idx(key, m);
    }

    /** the container's bytes, `meta` (a JSON object's members, without braces) in its header */
    pub fn bytes(&self, meta: &str) -> Vec<u8> {
        let mut table = String::new();
        let mut blob: Vec<u8> = Vec::new();
        for (k, (name, d)) in self.sections.iter().enumerate() {
            let (bytes, dtype, count): (Vec<u8>, &str, usize) = match d {
                Data::I16(v) => (v.iter().flat_map(|x| x.to_le_bytes()).collect(), "i16", v.len()),
                Data::I8(v) => (v.iter().map(|x| *x as u8).collect(), "i8", v.len()),
                Data::U8(v) => (v.clone(), "u8", v.len()),
                Data::U16(v) => (v.iter().flat_map(|x| x.to_le_bytes()).collect(), "u16", v.len()),
                Data::U32(v) => (v.iter().flat_map(|x| x.to_le_bytes()).collect(), "u32", v.len()),
                Data::F32(v) => (v.iter().flat_map(|x| x.to_le_bytes()).collect(), "f32", v.len()),
            };
            if k > 0 { table.push(','); }
            table.push_str(&format!("\"{name}\":{{\"offset\":{},\"length\":{},\"dtype\":\"{dtype}\",\"count\":{count}}}", blob.len(), bytes.len()));
            let pad = (8 - bytes.len() % 8) % 8;
            blob.extend_from_slice(&bytes);
            blob.extend(std::iter::repeat(0u8).take(pad));
        }
        let header = format!("{{{meta},\"sections\":{{{table}}}}}");
        let hpad = (8 - (8 + header.len()) % 8) % 8;
        let mut out = Vec::with_capacity(8 + header.len() + hpad + blob.len());
        out.extend_from_slice(b"ACR1");
        out.extend_from_slice(&(header.len() as u32).to_le_bytes());
        out.extend_from_slice(header.as_bytes());
        out.extend(std::iter::repeat(b' ').take(hpad));
        out.extend_from_slice(&blob);
        out
    }
}

/** meshes as one: their vertices one after another, their indices moved by where each one's vertices start; with each
 *  mesh's first index and its count of indices (the game draws every tree model's part from one buffer, a range a model:
 *  src/render/vegetation.ts) */
pub fn concat(ms: &[Mesh]) -> (Mesh, Vec<[u32; 2]>) {
    let mut o = Mesh { pos: Vec::new(), nrm: Vec::new(), uv: Vec::new(), card: Vec::new(), rank: Vec::new(), a: Vec::new(), idx: Vec::new(), cards: 0, piv: Vec::new() };
    let mut ranges = Vec::with_capacity(ms.len());
    for m in ms {
        let base = o.pos.len() as u32;
        ranges.push([o.idx.len() as u32, m.idx.len() as u32]);
        o.pos.extend_from_slice(&m.pos);
        o.nrm.extend_from_slice(&m.nrm);
        o.uv.extend_from_slice(&m.uv);
        o.a.extend_from_slice(&m.a);
        // (a tube has no cards: its centres and ranks stay empty, as its own did)
        // (a palm's ways to its fronds' attachments, a card's vertex each; none (0) for every other mesh's, so a merged
        // crown keeps them in step with its cards)
        if !m.card.is_empty() && (!m.piv.is_empty() || !o.piv.is_empty()) {
            o.piv.resize(o.card.len(), [0; 3]);
            o.piv.extend(m.piv.iter().copied().chain(std::iter::repeat([0; 3])).take(m.card.len()));
        }
        if !m.card.is_empty() { o.card.extend_from_slice(&m.card); o.rank.extend_from_slice(&m.rank); }
        o.idx.extend(m.idx.iter().map(|&i| i + base));
        o.cards += m.cards;
    }
    (o, ranges)
}
