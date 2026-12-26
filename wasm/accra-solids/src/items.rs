//! What tools/solids/dump.mjs writes: every authored building's drawn triangles and the shipped footprints under it.
use serde_json::Value;
use std::path::Path;

/// a shipped footprint: its rings (the outer one, then its courtyards), pulled straight up from `base` to `top`
#[derive(Clone, Debug)]
pub struct Foot {
    pub id: String,
    pub base: f32,
    pub top: f32,
    pub kind: u32,
    pub rings: Vec<Vec<[f32; 2]>>,
}

pub struct Item {
    pub kind: String,
    pub id: String,
    pub name: String,
    pub at: [f64; 2],
    /// structure, small parts, glass, clear glass: first triangle and how many, in the kind's file
    pub parts: Vec<(String, usize, usize)>,
    pub feet: Vec<Foot>,
    pub meta: Value,
}

/// nine floats a triangle: east, north, up of its corners
pub type Tri = [f32; 9];

/// the ground of a triangle laid on the terrain, each corner on what is under it (dump.mjs)
pub const DRAPED: u8 = 255;

/// one paving or lawn laid on the terrain: its triangles (in the kind's file), how high over it they lie at most, how large it is
pub struct Laid { pub tris: Vec<usize>, pub up: f32, pub area: f32 }

/// a triangle's area
pub fn area(t: &Tri) -> f32 {
    let (a, b) = ([t[3] - t[0], t[4] - t[1], t[5] - t[2]], [t[6] - t[0], t[7] - t[1], t[8] - t[2]]);
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt() / 2.0
}

pub struct Items {
    pub list: Vec<Item>,
    tris: Vec<Tri>,
    /// the ground each triangle stands on (the landmarks': dump.mjs)
    grp: Vec<u8>,
}

impl Items {
    pub fn read(dir: &Path, kind: &str) -> Items {
        let j: Value = serde_json::from_slice(&std::fs::read(dir.join(format!("{kind}.json"))).expect("run tools/solids/dump.mjs first")).unwrap();
        let raw = std::fs::read(dir.join(format!("{kind}.bin"))).unwrap();
        let tris = raw.chunks_exact(36).map(|c| std::array::from_fn(|k| f32::from_le_bytes(c[k * 4..k * 4 + 4].try_into().unwrap()))).collect();
        let f = |v: &Value| v.as_f64().unwrap_or(0.0) as f32;
        let list = j.as_array().unwrap().iter().map(|v| Item {
            kind: v["kind"].as_str().unwrap().into(),
            id: v["id"].as_str().unwrap().into(),
            name: v["name"].as_str().unwrap_or("").into(),
            at: [v["x"].as_f64().unwrap(), v["y"].as_f64().unwrap()],
            parts: v["parts"].as_object().unwrap().iter().map(|(k, r)| (k.clone(), r[0].as_u64().unwrap() as usize, r[1].as_u64().unwrap() as usize)).collect(),
            feet: v["feet"].as_array().unwrap().iter().map(|t| Foot {
                id: t["id"].as_str().unwrap().into(), base: f(&t["base"]), top: f(&t["top"]), kind: f(&t["type"]) as u32,
                rings: t["rings"].as_array().unwrap().iter().map(|r| r.as_array().unwrap().iter().map(|p| [f(&p[0]), f(&p[1])]).collect()).collect(),
            }).collect(),
            meta: v.clone(),
        }).collect();
        Items { list, tris, grp: std::fs::read(dir.join(format!("{kind}.grp"))).unwrap_or_default() }
    }

    /// the grounds an item's triangles stand on, in the order `tris` gives them (none: all on its own)
    pub fn grounds(&self, it: &Item) -> Vec<u8> {
        if self.grp.is_empty() { return Vec::new(); }
        it.parts.iter().flat_map(|(_, a, n)| self.grp[*a..*a + *n].iter().copied()).collect()
    }

    pub fn tris<'a>(&'a self, it: &'a Item) -> impl Iterator<Item = &'a Tri> + 'a {
        it.parts.iter().flat_map(move |(_, a, n)| self.tris[*a..*a + *n].iter())
    }

    pub fn tri(&self, k: usize) -> Tri { self.tris[k] }

    /// the pavings and lawns an item lays on the terrain: flat triangles of one colour that share corners (`rgb`: the kind's colours)
    pub fn laid(&self, it: &Item, rgb: &[u8], group: u8) -> Vec<Laid> {
        if self.grp.is_empty() { return Vec::new(); }
        let flat: Vec<usize> = it.parts.iter().flat_map(|(_, a, n)| *a..*a + *n).filter(|&k| {
            let t = &self.tris[k];
            let over = ((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])).abs() / 2.0;
            self.grp[k] == group && t[2].max(t[5]).max(t[8]) < 0.6 && over > 0.97 * area(t) && over > 0.001
        }).collect();
        let mut up: Vec<usize> = (0..flat.len()).collect();
        fn root(up: &mut [usize], mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }
        let mut at: std::collections::HashMap<([i32; 3], [u8; 3]), usize> = Default::default();
        for (i, &k) in flat.iter().enumerate() {
            let (t, c) = (&self.tris[k], [rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]]);
            for q in 0..3 {
                let o = *at.entry((std::array::from_fn(|a| (t[q * 3 + a] * 50.0).round() as i32), c)).or_insert(i);
                let (a, b) = (root(&mut up, i), root(&mut up, o));
                up[a] = b;
            }
        }
        let mut of: std::collections::BTreeMap<usize, Laid> = Default::default();
        // (one drawn twice counts once: a third of the dark grass of the University's practice pitch is, and it was taken for torn)
        let mut had: std::collections::HashSet<([u32; 9], [u8; 3])> = Default::default();
        for (i, &k) in flat.iter().enumerate() {
            let t = &self.tris[k];
            if !had.insert((t.map(f32::to_bits), [rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]])) { continue; }
            let l = of.entry(root(&mut up, i)).or_insert(Laid { tris: Vec::new(), up: 0.0, area: 0.0 });
            l.tris.push(k);
            l.up = l.up.max(t[2]).max(t[5]).max(t[8]);
            l.area += area(t);
        }
        of.into_values().collect()
    }

    pub fn part<'a>(&'a self, it: &Item, name: &str) -> &'a [Tri] {
        it.parts.iter().find(|p| p.0 == name).map_or(&[], |p| &self.tris[p.1..p.1 + p.2])
    }
}

/// is a point in a footprint (its courtyards left out)
pub fn inside(f: &Foot, x: f32, y: f32) -> bool {
    let mut c = false;
    for r in &f.rings {
        for k in 0..r.len() {
            let (a, b) = (r[k], r[(k + 1) % r.len()]);
            if (a[1] > y) != (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] {
                c = !c;
            }
        }
    }
    c
}

/// how far a point is from a footprint's outline
pub fn from_edge(f: &Foot, x: f32, y: f32) -> f32 {
    let mut d = f32::MAX;
    for r in &f.rings {
        for k in 0..r.len() {
            let (a, b) = (r[k], r[(k + 1) % r.len()]);
            let (ex, ey) = (b[0] - a[0], b[1] - a[1]);
            let t = (((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey).max(1e-9)).clamp(0.0, 1.0);
            d = d.min((x - a[0] - ex * t).hypot(y - a[1] - ey * t));
        }
    }
    d
}
