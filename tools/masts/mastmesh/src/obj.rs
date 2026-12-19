//! The collection's files read: positions and faces only (the files carry no materials; the textures are laid by the
//! game's own box mapping). Metres, y up, as the files stand.
use std::fs;

pub struct Obj { pub pos: Vec<[f32; 3]>, pub tris: Vec<[u32; 3]> }

pub fn read(path: &str) -> Obj {
    let s = fs::read_to_string(path).unwrap_or_else(|e| panic!("{path}: {e}"));
    let mut o = Obj { pos: Vec::new(), tris: Vec::new() };
    for l in s.lines() {
        if let Some(r) = l.strip_prefix("v ") {
            let mut it = r.split_ascii_whitespace().map(|x| x.parse::<f32>().unwrap() * 0.01);
            o.pos.push([it.next().unwrap(), it.next().unwrap(), it.next().unwrap()]);
        } else if let Some(r) = l.strip_prefix("f ") {
            let v: Vec<u32> = r.split_ascii_whitespace().map(|x| x.split('/').next().unwrap().parse::<u32>().unwrap() - 1).collect();
            for k in 1..v.len() - 1 {
                o.tris.push([v[0], v[k], v[k + 1]]);
            }
        }
    }
    o
}

/// the triangles' connected parts, vertices at one place taken as one (welded at 0.05 mm)
pub fn parts(o: &Obj) -> Vec<Vec<[[f32; 3]; 3]>> {
    let mut id = std::collections::HashMap::new();
    let key = |p: [f32; 3]| [(p[0] * 2e4).round() as i64, (p[1] * 2e4).round() as i64, (p[2] * 2e4).round() as i64];
    let w: Vec<u32> = o.pos.iter().map(|&p| { let n = id.len() as u32; *id.entry(key(p)).or_insert(n) }).collect();
    let mut up: Vec<u32> = (0..id.len() as u32).collect();
    fn f(up: &mut [u32], mut a: u32) -> u32 {
        while up[a as usize] != a { up[a as usize] = up[up[a as usize] as usize]; a = up[a as usize]; }
        a
    }
    // (the files are triangle strips: zero-area triangles join one part to the next, and are not faces)
    for t in &o.tris {
        let q = [w[t[0] as usize], w[t[1] as usize], w[t[2] as usize]];
        if q[0] == q[1] || q[1] == q[2] || q[0] == q[2] { continue; }
        let a = f(&mut up, q[0]);
        for k in 1..3 { let b = f(&mut up, q[k]); up[b as usize] = a; }
    }
    let mut of = std::collections::BTreeMap::new();
    for t in &o.tris {
        let (a, b, c) = (w[t[0] as usize], w[t[1] as usize], w[t[2] as usize]);
        if a == b || b == c || a == c { continue; }
        let r = f(&mut up, a);
        of.entry(r).or_insert_with(Vec::new).push([o.pos[t[0] as usize], o.pos[t[1] as usize], o.pos[t[2] as usize]]);
    }
    of.into_values().collect()
}
