//! The near parts of a hand-built model taken out of its GLB and packed, a file a bar (src/nearkit.rs), and the GLB
//! without them, but for the large and plain ones (`STAYS`), which are drawn with it from anywhere. Run by tools/hero/nearpack.mjs, which has the looks read by the game's own parseLook, gzips the files
//! and puts them where the game reads them:
//!
//!   cargo run --release --example nearpack -- <model.glb> <job.json> <out dir>
//!
//! job.json: { "id": the model's, "anchor": [x, y], "materials": [{ "col": [4], "pbr": [4], "flags": n, "glass": bool }] in
//! the GLB's order, "bars": [{ "id", "kit": its fittings' name after nearkit_, "outline": [[x, y], ...] }] (metres on the
//! map) }. Writes <out>/<id>.glb and <out>/near/<id>.<bar>.raw, and what each came to on the standard output (JSON).
//! A test here does the two beaches and prints the worst of what rounding did.
use accra_gen::nearkit::write::{check, file, sum, tidy, Error, Part};
use accra_gen::nearkit::{Look, Trs, LONG, TEX};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

/// a part farther than this from every bar (m) goes into a file of its own stretch of beach
const NEAR_BAR: f64 = 8.0;
/// such a stretch's side (m)
const OPEN: f64 = 48.0;

/// what shows from afar: so much of it to see (m2, its two longest sides) and no more triangles than that is worth
const SHOWS: f64 = 0.03;
const WORTH: f64 = 900.0;
/// what of a bar's own is seen from any distance (a name board, a wall, the painted band along its foot, a floor) and
/// costs next to nothing: it stays in the model, not in the bar's file (m2, and triangles a m2 at most)
const STAYS: f64 = 1.5;
const PLAIN: f64 = 12.0;

struct Glb {
    j: Value,
    bin: Vec<u8>,
}

impl Glb {
    fn read(b: &[u8]) -> Result<Glb, String> {
        let u = |at: usize| -> Result<usize, String> { Ok(u32::from_le_bytes(b.get(at..at + 4).ok_or("cut short")?.try_into().unwrap()) as usize) };
        if u(0)? != 0x46546c67 || u(4)? != 2 || u(16)? != 0x4e4f534a {
            return Err("not a glTF 2 binary".into());
        }
        let n = u(12)?;
        let j: Value = serde_json::from_slice(b.get(20..20 + n).ok_or("cut short")?).map_err(|e| e.to_string())?;
        let m = u(20 + n)?;
        Ok(Glb { j, bin: b.get(28 + n..28 + n + m).ok_or("cut short")?.to_vec() })
    }

    fn list(&self, k: &str) -> &[Value] {
        self.j.get(k).and_then(|v| v.as_array()).map(|v| v.as_slice()).unwrap_or(&[])
    }

    /// where an accessor's bytes lie
    fn span(&self, i: usize) -> (usize, usize) {
        let a = &self.list("accessors")[i];
        let v = &self.list("bufferViews")[num(&a["bufferView"])];
        let size = match a["type"].as_str().unwrap() { "SCALAR" => 1, "VEC2" => 2, "VEC3" => 3, "VEC4" => 4, t => panic!("accessor {i}: {t}") }
            * match num(&a["componentType"]) { 5126 | 5125 => 4, 5123 => 2, 5121 => 1, t => panic!("accessor {i}: {t}") };
        assert!(v.get("byteStride").map_or(true, |s| num(s) == size) && a.get("sparse").is_none(), "accessor {i} is interleaved or sparse");
        let at = v.get("byteOffset").map_or(0, num) + a.get("byteOffset").map_or(0, num);
        (at, num(&a["count"]) * size)
    }

    fn floats<const N: usize>(&self, i: usize) -> Vec<[f32; N]> {
        assert_eq!(num(&self.list("accessors")[i]["componentType"]), 5126, "accessor {i} is not of floats");
        let (at, n) = self.span(i);
        self.bin[at..at + n].chunks_exact(4 * N).map(|c| std::array::from_fn(|k| f32::from_le_bytes(c[k * 4..k * 4 + 4].try_into().unwrap()))).collect()
    }

    fn whole(&self, i: usize) -> Vec<u32> {
        let (at, n) = self.span(i);
        let b = &self.bin[at..at + n];
        match num(&self.list("accessors")[i]["componentType"]) {
            5125 => b.chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap())).collect(),
            5123 => b.chunks_exact(2).map(|c| u16::from_le_bytes(c.try_into().unwrap()) as u32).collect(),
            _ => b.iter().map(|c| *c as u32).collect(),
        }
    }
}

fn num(v: &Value) -> usize { v.as_u64().unwrap_or_else(|| panic!("not a whole number: {v}")) as usize }
fn nums(v: Option<&Value>, or: &[f64]) -> Vec<f64> { v.and_then(|v| v.as_array()).map_or(or.to_vec(), |a| a.iter().map(|x| x.as_f64().unwrap()).collect()) }

struct Bar {
    id: String,
    kit: String,
    outline: Vec<[f64; 2]>,
}

/// how far a place on the map is from an outline (0 inside)
fn apart(p: [f64; 2], o: &[[f64; 2]]) -> f64 {
    let (mut d, mut inside) = (f64::MAX, false);
    for i in 0..o.len() {
        let (a, b) = (o[(i + o.len() - 1) % o.len()], o[i]);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let t = (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy).max(1e-12)).max(0.0).min(1.0);
        d = d.min((p[0] - a[0] - dx * t).hypot(p[1] - a[1] - dy * t));
        if (b[1] > p[1]) != (a[1] > p[1]) && p[0] < dx * (p[1] - a[1]) / dy + a[0] {
            inside = !inside;
        }
    }
    if inside { 0.0 } else { d }
}

/// the near parts of one bar: its own, and the copies of the repeated ones by their shape's number
#[derive(Default)]
struct Kit {
    own: Part,
    copies: BTreeMap<usize, Vec<Trs>>,
}

/// adds the triangles of `s` that `keep` names to `to`, the vertices with them, look by look as they come
fn add(to: &mut Part, s: &Part, keep: &[bool]) {
    let mut at = 0;
    let mut tri = 0;
    for (n, look) in &s.runs {
        let mut new: HashMap<u32, u32> = HashMap::new();
        let v0 = to.pos.len();
        while tri * 3 < s.idx.len() && (s.idx[tri * 3] as usize) < at + n {
            if keep[tri] {
                for i in &s.idx[tri * 3..tri * 3 + 3] {
                    let k = *new.entry(*i).or_insert_with(|| {
                        to.pos.push(s.pos[*i as usize]);
                        to.nrm.push(s.nrm[*i as usize]);
                        to.uv.push(s.uv[*i as usize]);
                        to.pos.len() as u32 - 1
                    });
                    to.idx.push(k);
                }
            }
            tri += 1;
        }
        if to.pos.len() > v0 {
            to.runs.push((to.pos.len() - v0, *look));
        }
        at += n;
    }
    assert_eq!(tri * 3, s.idx.len());
}

/// the pieces of a part (what touches, corner on corner, whatever its look): each triangle's piece
fn pieces(p: &Part) -> (Vec<usize>, usize) {
    let mut at: HashMap<[i32; 3], u32> = HashMap::new();
    let mut root: Vec<u32> = Vec::new();
    let id: Vec<u32> = p.pos.iter().map(|v| {
        *at.entry(v.map(|c| (c * 5000.0).round() as i32)).or_insert_with(|| { root.push(root.len() as u32); root.len() as u32 - 1 })
    }).collect();
    fn find(r: &mut [u32], mut i: u32) -> u32 {
        while r[i as usize] != i {
            r[i as usize] = r[r[i as usize] as usize];
            i = r[i as usize];
        }
        i
    }
    for t in p.idx.chunks(3) {
        let a = find(&mut root, id[t[0] as usize]);
        for v in &t[1..] {
            let b = find(&mut root, id[*v as usize]);
            root[b as usize] = a;
        }
    }
    let mut no: HashMap<u32, usize> = HashMap::new();
    let of = p.idx.chunks(3).map(|t| { let r = find(&mut root, id[t[0] as usize]); let n = no.len(); *no.entry(r).or_insert(n) }).collect();
    (of, no.len())
}

/// the two longest sides of a box, one times the other: how much of a thing there is to see (m2)
fn seen(lo: [f64; 3], hi: [f64; 3]) -> f64 {
    let mut d = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    d.sort_by(f64::total_cmp);
    d[2] * d[1].max(0.004)
}

struct Made {
    id: String,
    parts: Vec<Part>,
}

/// the near parts by the bar they stand at, and those that stay in the model
fn split(g: &Glb, job: &Value, looks: &[Look]) -> (Vec<Made>, Part) {
    let anchor = nums(job.get("anchor"), &[0.0, 0.0]);
    let bars: Vec<Bar> = job["bars"].as_array().unwrap().iter().map(|b| Bar { id: b["id"].as_str().unwrap().into(), kit: b["kit"].as_str().unwrap().into(),
        outline: b["outline"].as_array().unwrap().iter().map(|p| [p[0].as_f64().unwrap(), p[1].as_f64().unwrap()]).collect() }).collect();
    let map = |x: f64, z: f64| [anchor[0] + x, anchor[1] - z];
    // whose a thing is: the nearest bar's, or its stretch of open beach
    let whose = |x: f64, z: f64| -> String {
        let p = map(x, z);
        let (d, b) = bars.iter().map(|b| (apart(p, &b.outline), b)).min_by(|a, b| a.0.total_cmp(&b.0)).unwrap();
        if d <= NEAR_BAR { b.id.clone() } else { format!("open-{}-{}", (x / OPEN).floor() as i64 + 50, (z / OPEN).floor() as i64 + 50) }
    };
    let nodes = g.list("nodes");
    let mut shapes: Vec<Part> = Vec::new();
    let mut kits: BTreeMap<String, Kit> = BTreeMap::new();
    // a mesh's primitives as one part (each a run)
    let part = |mesh: usize| -> Part {
        let mut p = Part::default();
        for q in g.list("meshes")[mesh]["primitives"].as_array().unwrap() {
            let at = &q["attributes"];
            let (b, look) = (p.pos.len() as u32, num(&q["material"]));
            let pos = g.floats::<3>(num(&at["POSITION"]));
            p.uv.extend(match at.get("TEXCOORD_0") {
                // (glTF's v runs down the picture, the shader's up: src/gen/landmark.ts)
                Some(t) => g.floats::<2>(num(t)).iter().map(|t| [t[0], (1.0 - t[1] as f64) as f32]).collect(),
                None => vec![[0.0f32; 2]; pos.len()],
            });
            p.nrm.extend(g.floats::<3>(num(&at["NORMAL"])));
            p.runs.push((pos.len(), look));
            p.pos.extend(pos);
            p.idx.extend(g.whole(num(&q["indices"])).iter().map(|i| b + i));
        }
        // (stick_*: a metre of a joist, a rafter or a rail, drawn out to each one's length: nearkit.rs LONG)
        p.long = g.list("meshes")[mesh]["name"].as_str().is_some_and(|n| n.starts_with("stick_"));
        p
    };
    for i in near(g) {
        let nd = &nodes[i.node];
        let Some(mesh) = nd.get("mesh").map(num) else { continue };
        let name = nd["name"].as_str().unwrap_or("");
        let plain = ["translation", "rotation", "scale"].iter().all(|k| nd.get(*k).is_none());
        let inst = nd.get("extensions").and_then(|e| e.get("EXT_mesh_gpu_instancing")).map(|e| &e["attributes"]);
        let p = part(mesh);
        if let Some(a) = inst {
            assert!(plain, "{name}: an instanced part moved by its node");
            let t = g.floats::<3>(num(&a["TRANSLATION"]));
            let q = a.get("ROTATION").map(|v| g.floats::<4>(num(v)));
            let s = a.get("SCALE").map(|v| g.floats::<3>(num(v)));
            for k in 0..t.len() {
                let c = Trs { t: t[k].map(|v| v as f64), q: q.as_ref().map_or([0.0, 0.0, 0.0, 1.0], |q| q[k].map(|v| v as f64)), s: s.as_ref().map_or([1.0; 3], |s| s[k].map(|v| v as f64)) };
                kits.entry(whose(c.t[0], c.t[2])).or_default().copies.entry(shapes.len()).or_default().push(c);
            }
            shapes.push(p);
        } else if !plain {
            // (one of a repeated part: an instance of itself, as the loader has it)
            let v = |k: &str, or: &[f64]| nums(nd.get(k), or);
            let (t, q, s) = (v("translation", &[0.0; 3]), v("rotation", &[0.0, 0.0, 0.0, 1.0]), v("scale", &[1.0; 3]));
            let c = Trs { t: [t[0], t[1], t[2]], q: [q[0], q[1], q[2], q[3]], s: [s[0], s[1], s[2]] };
            kits.entry(whose(c.t[0], c.t[2])).or_default().copies.entry(shapes.len()).or_default().push(c);
            shapes.push(p);
        } else if let Some(b) = name.strip_prefix("nearkit_").and_then(|n| bars.iter().find(|b| b.kit == n.split('-').next().unwrap())) {
            // (nearkit_<bar>, and nearkit_<bar>-2 where one object would have more materials than the model editor's 256)
            add(&mut kits.entry(b.id.clone()).or_default().own, &p, &vec![true; p.idx.len() / 3]);
        } else {
            // what belongs to no bar: piece by piece to the nearest
            let (of, n) = pieces(&p);
            let mut mid = vec![([f64::MAX; 2], [f64::MIN; 2]); n];
            for (t, k) in p.idx.chunks(3).zip(&of) {
                for v in t {
                    let v = p.pos[*v as usize];
                    for (i, c) in [v[0], v[2]].iter().enumerate() {
                        mid[*k].0[i] = mid[*k].0[i].min(*c as f64);
                        mid[*k].1[i] = mid[*k].1[i].max(*c as f64);
                    }
                }
            }
            let to: Vec<String> = mid.iter().map(|(a, b)| whose((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5)).collect();
            let mut names: Vec<&String> = to.iter().collect();
            names.sort();
            names.dedup();
            for b in names {
                let keep: Vec<bool> = of.iter().map(|k| to[*k] == *b).collect();
                add(&mut kits.entry(b.clone()).or_default().own, &p, &keep);
            }
        }
    }
    // a bar's parts: what of its own stays in the model, what shows from afar, what does not, and the repeated ones with
    // those that show first
    let mut large = Part::default();
    let made = kits.into_iter().map(|(id, k)| {
        let mut parts = Vec::new();
        let (of, n) = pieces(&k.own);
        let mut b = vec![([f64::MAX; 3], [f64::MIN; 3], 0usize); n];
        for (t, p) in k.own.idx.chunks(3).zip(&of) {
            for v in t {
                let v = k.own.pos[*v as usize];
                for i in 0..3 {
                    b[*p].0[i] = b[*p].0[i].min(v[i] as f64);
                    b[*p].1[i] = b[*p].1[i].max(v[i] as f64);
                }
            }
            b[*p].2 += 1;
        }
        let is: Vec<(bool, bool)> = b.iter().map(|(lo, hi, n)| { let (a, n) = (seen(*lo, *hi), *n as f64); (a >= STAYS && n <= PLAIN * a, a >= SHOWS && n <= WORTH * a) }).collect();
        add(&mut large, &k.own, &of.iter().map(|p| is[*p].0).collect::<Vec<_>>());
        for far in [true, false] {
            let keep: Vec<bool> = of.iter().map(|p| is[*p] == (false, far)).collect();
            let mut p = Part { far: far as usize, ..Default::default() };
            add(&mut p, &k.own, &keep);
            if !p.idx.is_empty() {
                parts.push(p);
            }
        }
        for (s, mut c) in k.copies {
            let mut p = shapes[s].clone();
            let (mut lo, mut hi) = ([f64::MAX; 3], [f64::MIN; 3]);
            for v in &p.pos {
                for i in 0..3 {
                    lo[i] = lo[i].min(v[i] as f64);
                    hi[i] = hi[i].max(v[i] as f64);
                }
            }
            let tris = (p.idx.len() / 3) as f64;
            let far = |c: &Trs| { let a = seen([lo[0] * c.s[0], lo[1] * c.s[1], lo[2] * c.s[2]], [hi[0] * c.s[0], hi[1] * c.s[1], hi[2] * c.s[2]]); a >= SHOWS && tris <= WORTH * a };
            // (those near one another next to one another: smaller changes from one to the next)
            c.sort_by(|a, b| far(b).cmp(&far(a)).then(a.s[1].total_cmp(&b.s[1])).then(a.t[1].total_cmp(&b.t[1])).then(a.t[0].total_cmp(&b.t[0])));
            p.far = c.iter().filter(|c| far(c)).count();
            p.copies = c;
            parts.push(p);
        }
        for p in &mut parts {
            tidy(p, looks);
        }
        Made { id, parts }
    }).collect();
    (made, large)
}

/// the model with a part more, a primitive a look: an object at its root, or more where one would have more looks than
/// the model editor's reader takes (256)
fn with(g: &Glb, name: &str, p: &Part) -> Glb {
    let (mut j, mut bin) = (g.j.clone(), g.bin.clone());
    let mut by: BTreeMap<usize, Part> = BTreeMap::new();
    let (mut at, mut tri) = (0, 0);
    for (n, look) in &p.runs {
        let q = by.entry(*look).or_default();
        let b = q.pos.len() as u32;
        q.pos.extend(&p.pos[at..at + n]);
        q.nrm.extend(&p.nrm[at..at + n]);
        q.uv.extend(&p.uv[at..at + n]);
        while tri * 3 < p.idx.len() && (p.idx[tri * 3] as usize) < at + n {
            q.idx.extend(p.idx[tri * 3..tri * 3 + 3].iter().map(|i| b + i - at as u32));
            tri += 1;
        }
        at += n;
    }
    let len = |j: &Value, k: &str| j[k].as_array().unwrap().len();
    let mut put = |j: &mut Value, bytes: &[u8], mut a: Value| -> usize {
        while bin.len() % 4 != 0 {
            bin.push(0);
        }
        a["bufferView"] = json!(len(j, "bufferViews"));
        j["bufferViews"].as_array_mut().unwrap().push(json!({ "buffer": 0, "byteOffset": bin.len(), "byteLength": bytes.len() }));
        bin.extend(bytes);
        j["accessors"].as_array_mut().unwrap().push(a);
        len(j, "accessors") - 1
    };
    let mut prims = Vec::new();
    for (look, q) in &by {
        let f = |v: &[[f32; 3]]| v.iter().flatten().flat_map(|c| c.to_le_bytes()).collect::<Vec<u8>>();
        let (lo, hi) = q.pos.iter().fold(([f32::MAX; 3], [f32::MIN; 3]), |(l, h), v| (std::array::from_fn(|i| l[i].min(v[i])), std::array::from_fn(|i| h[i].max(v[i]))));
        let n = q.pos.len();
        let pos = put(&mut j, &f(&q.pos), json!({ "componentType": 5126, "count": n, "type": "VEC3", "min": lo, "max": hi }));
        let nrm = put(&mut j, &f(&q.nrm), json!({ "componentType": 5126, "count": n, "type": "VEC3" }));
        // (the file's v runs down the picture)
        let uv: Vec<u8> = q.uv.iter().flat_map(|t| [t[0], (1.0 - t[1] as f64) as f32]).flat_map(|c| c.to_le_bytes()).collect();
        let uv = put(&mut j, &uv, json!({ "componentType": 5126, "count": n, "type": "VEC2" }));
        let idx: Vec<u8> = if n <= 65535 { q.idx.iter().flat_map(|i| (*i as u16).to_le_bytes()).collect() } else { q.idx.iter().flat_map(|i| i.to_le_bytes()).collect() };
        let idx = put(&mut j, &idx, json!({ "componentType": if n <= 65535 { 5123 } else { 5125 }, "count": q.idx.len(), "type": "SCALAR" }));
        prims.push(json!({ "attributes": { "POSITION": pos, "NORMAL": nrm, "TEXCOORD_0": uv }, "indices": idx, "material": look }));
    }
    let scene = j.get("scene").map_or(0, num);
    for (i, prims) in prims.chunks(250).enumerate() {
        let name = if i == 0 { name.to_string() } else { format!("{name}-{}", i + 1) };
        let (mesh, node) = (len(&j, "meshes"), len(&j, "nodes"));
        j["meshes"].as_array_mut().unwrap().push(json!({ "name": name, "primitives": prims }));
        j["nodes"].as_array_mut().unwrap().push(json!({ "name": name, "mesh": mesh }));
        j["scenes"][scene]["nodes"].as_array_mut().unwrap().push(json!(node));
    }
    Glb { j, bin }
}

struct Near {
    node: usize,
}

/// the nodes under one named near* (itself, or any above it)
fn near(g: &Glb) -> Vec<Near> {
    let nodes = g.list("nodes");
    let mut out = Vec::new();
    fn walk(nodes: &[Value], i: usize, near: bool, plain: bool, out: &mut Vec<Near>) {
        let n = &nodes[i];
        let near = near || n["name"].as_str().unwrap_or("").starts_with("near");
        if near {
            assert!(plain, "node {i} stands under one that is moved: not read here");
            out.push(Near { node: i });
        }
        let still = ["translation", "rotation", "scale", "matrix"].iter().all(|k| n.get(*k).is_none());
        for c in n.get("children").and_then(|c| c.as_array()).into_iter().flatten() {
            walk(nodes, num(c), near, plain && still, out);
        }
    }
    let s = &g.list("scenes")[g.j.get("scene").map_or(0, num)];
    for n in s["nodes"].as_array().unwrap() {
        walk(nodes, num(n), false, true, &mut out);
    }
    out
}

/// The model without its near parts, and without the materials, accessors and bytes only they used.
fn rest(g: &Glb) -> Vec<u8> {
    let gone: std::collections::HashSet<usize> = near(g).iter().map(|n| n.node).collect();
    let nodes = g.list("nodes");
    // old number -> new, in the old order
    let numbers = |keep: Vec<usize>| -> BTreeMap<usize, usize> { let mut k = keep; k.sort(); k.dedup(); k.into_iter().enumerate().map(|(n, o)| (o, n)).collect() };
    let nn = numbers((0..nodes.len()).filter(|i| !gone.contains(i)).collect());
    let mesh = numbers(nn.keys().filter_map(|i| nodes[*i].get("mesh").map(num)).collect());
    let (mut mats, mut accs) = (Vec::new(), Vec::new());
    for m in mesh.keys() {
        for p in g.list("meshes")[*m]["primitives"].as_array().unwrap() {
            mats.extend(p.get("material").map(num));
            accs.extend(p.get("indices").map(num));
            accs.extend(p["attributes"].as_object().unwrap().values().map(num));
        }
    }
    for i in nn.keys() {
        if let Some(a) = nodes[*i].pointer("/extensions/EXT_mesh_gpu_instancing/attributes") {
            accs.extend(a.as_object().unwrap().values().map(num));
        }
    }
    let (mats, accs) = (numbers(mats), numbers(accs));
    let (mut bin, mut views, mut accessors) = (Vec::new(), Vec::new(), Vec::new());
    let mut had: HashMap<(usize, usize), usize> = HashMap::new();
    for a in accs.keys() {
        let (at, n) = g.span(*a);
        let view = *had.entry((at, n)).or_insert_with(|| {
            let v = &g.list("bufferViews")[num(&g.list("accessors")[*a]["bufferView"])];
            let mut o = json!({ "buffer": 0, "byteOffset": bin.len(), "byteLength": n });
            if let Some(t) = v.get("target") {
                o["target"] = t.clone();
            }
            bin.extend(&g.bin[at..at + n]);
            while bin.len() % 4 != 0 {
                bin.push(0);
            }
            views.push(o);
            views.len() - 1
        });
        let mut o = g.list("accessors")[*a].clone();
        o["bufferView"] = json!(view);
        o.as_object_mut().unwrap().remove("byteOffset");
        accessors.push(o);
    }
    let renumber = |v: &mut Value, by: &BTreeMap<usize, usize>| *v = json!(by[&num(v)]);
    let mut j = Map::new();
    for (k, v) in g.j.as_object().unwrap() {
        let v = match k.as_str() {
            "nodes" => nn.keys().map(|i| {
                let mut n = nodes[*i].clone();
                if let Some(m) = n.get_mut("mesh") {
                    renumber(m, &mesh);
                }
                if let Some(c) = n.get_mut("children").and_then(|c| c.as_array_mut()) {
                    c.retain(|c| !gone.contains(&num(c)));
                    c.iter_mut().for_each(|c| renumber(c, &nn));
                }
                if n.get("children").and_then(|c| c.as_array()).is_some_and(|c| c.is_empty()) {
                    n.as_object_mut().unwrap().remove("children");
                }
                if let Some(a) = n.pointer_mut("/extensions/EXT_mesh_gpu_instancing/attributes") {
                    a.as_object_mut().unwrap().values_mut().for_each(|v| renumber(v, &accs));
                }
                n
            }).collect(),
            "scenes" => v.as_array().unwrap().iter().map(|s| {
                let mut s = s.clone();
                let l = s["nodes"].as_array_mut().unwrap();
                l.retain(|c| !gone.contains(&num(c)));
                l.iter_mut().for_each(|c| renumber(c, &nn));
                s
            }).collect(),
            "meshes" => mesh.keys().map(|m| {
                let mut m = g.list("meshes")[*m].clone();
                for p in m["primitives"].as_array_mut().unwrap() {
                    if let Some(v) = p.get_mut("material") {
                        renumber(v, &mats);
                    }
                    if let Some(v) = p.get_mut("indices") {
                        renumber(v, &accs);
                    }
                    p["attributes"].as_object_mut().unwrap().values_mut().for_each(|v| renumber(v, &accs));
                }
                m
            }).collect(),
            "materials" => mats.keys().map(|m| g.list("materials")[*m].clone()).collect(),
            "accessors" => Value::Array(accessors.clone()),
            "bufferViews" => Value::Array(views.clone()),
            "buffers" => json!([{ "byteLength": bin.len() }]),
            _ => v.clone(),
        };
        j.insert(k.clone(), v);
    }
    // (an extension nothing left uses is not named)
    if !nn.keys().any(|i| nodes[*i].pointer("/extensions/EXT_mesh_gpu_instancing").is_some()) {
        for k in ["extensionsUsed", "extensionsRequired"] {
            if let Some(l) = j.get_mut(k).and_then(|l| l.as_array_mut()) {
                l.retain(|e| e != "EXT_mesh_gpu_instancing");
                if l.is_empty() {
                    j.remove(k);
                }
            }
        }
    }
    let mut text = serde_json::to_vec(&Value::Object(j)).unwrap();
    while text.len() % 4 != 0 {
        text.push(b' ');
    }
    let mut out = Vec::new();
    out.extend(0x46546c67u32.to_le_bytes());
    out.extend(2u32.to_le_bytes());
    out.extend(((28 + text.len() + bin.len()) as u32).to_le_bytes());
    out.extend((text.len() as u32).to_le_bytes());
    out.extend(0x4e4f534au32.to_le_bytes());
    out.extend(&text);
    out.extend((bin.len() as u32).to_le_bytes());
    out.extend(0x004e4942u32.to_le_bytes());
    out.extend(&bin);
    out
}

/// the looks by the GLB's materials, each look once
fn looks_of(job: &Value) -> Vec<Look> {
    job["materials"].as_array().unwrap().iter().map(|m| {
        let four = |k: &str| { let v = nums(m.get(k), &[]); [v[0] as u8, v[1] as u8, v[2] as u8, v[3] as u8] };
        Look { col: four("col"), pbr: four("pbr"), flags: num(&m["flags"]) as u8 }
    }).collect()
}

/// a bar's parts with the looks they use alone, and its file
fn pack(m: &Made, looks: &[Look]) -> (Vec<u8>, Error) {
    let mut own: Vec<Look> = Vec::new();
    let mut parts = m.parts.clone();
    for p in &mut parts {
        let mut runs: Vec<(usize, usize)> = Vec::new();
        for (n, l) in &p.runs {
            let k = Look { flags: looks[*l].flags | if p.long && looks[*l].flags & TEX != 0 { LONG } else { 0 }, ..looks[*l] };
            let l = own.iter().position(|o| *o == k).unwrap_or_else(|| { own.push(k); own.len() - 1 });
            match runs.last_mut() {
                Some(r) if r.1 == l => r.0 += n,
                _ => runs.push((*n, l)),
            }
        }
        p.runs = runs;
    }
    let f = file(&parts, &own);
    let e = check(&f, &parts, &own).unwrap_or_else(|e| panic!("{}: {e}", m.id));
    (f, e)
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let [glb, job, out] = &a[..] else { panic!("nearpack <model.glb> <job.json> <out dir>") };
    let g = Glb::read(&std::fs::read(glb).unwrap()).unwrap();
    let job: Value = serde_json::from_slice(&std::fs::read(job).unwrap()).unwrap();
    let (id, looks) = (job["id"].as_str().unwrap(), looks_of(&job));
    assert_eq!(looks.len(), g.list("materials").len(), "the looks are another model's");
    let dir = Path::new(out).join("near");
    std::fs::create_dir_all(&dir).unwrap();
    let anchor = nums(job.get("anchor"), &[0.0, 0.0]);
    let mut list = Vec::new();
    let (made, large) = split(&g, &job, &looks);
    for m in made {
        let (f, e) = pack(&m, &looks);
        let s = sum(&f);
        std::fs::write(dir.join(format!("{id}.{}.raw", m.id)), &f).unwrap();
        let r3 = |v: f64| (v * 1000.0).round() / 1000.0;
        list.push(json!({ "id": m.id, "bounds": [r3(anchor[0] + s.lo[0]), r3(anchor[1] - s.hi[2]), r3(anchor[0] + s.hi[0]), r3(anchor[1] - s.lo[2])],
            "box": [s.lo.map(r3), s.hi.map(r3)], "sphere": s.sphere.map(r3), "tris": s.indices / 3, "far": s.far / 3, "verts": s.verts,
            "raw": f.len(), "shapes": m.parts.len(), "copies": m.parts.iter().map(|p| p.copies.len()).sum::<usize>(), "gpu": s.verts * 24 + s.indices * if s.short { 2 } else { 4 },
            "step": s.step * 1000.0, "worst": { "pos": e.pos, "nrm": e.nrm, "uv": e.uv, "uvLong": e.uv_long, "col": e.col } }));
    }
    let body = rest(&with(&g, "fittings_large", &large));
    std::fs::write(Path::new(out).join(format!("{id}.glb")), &body).unwrap();
    println!("{}", json!({ "id": id, "glb": body.len(), "bars": list, "stays": large.idx.len() / 3 }));
}

/// The two beaches there and back (tools/hero/nearpack.mjs leaves each one's job beside its files): the triangles all
/// there, and the worst of what rounding did to each attribute.
#[test]
fn both_beaches() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../pipeline/cache/barkit");
    for id in ["labadi-beach", "laboma-beach"] {
        let (Ok(glb), Ok(job)) = (std::fs::read(root.join(format!("out/{id}.glb"))), std::fs::read(root.join(format!("packed/{id}.job.json")))) else {
            println!("{id}: not built here, left out");
            continue;
        };
        let (g, job) = (Glb::read(&glb).unwrap(), serde_json::from_slice::<Value>(&job).unwrap());
        let looks = looks_of(&job);
        if looks.len() != g.list("materials").len() {
            println!("{id}: built again since it was packed, left out (tools/hero/nearpack.mjs)");
            continue;
        }
        let mut worst = Error::default();
        let mut tris = 0;
        let (made, large) = split(&g, &job, &looks);
        for m in &made {
            let (f, e) = pack(m, &looks);
            tris += sum(&f).indices / 3;
            for (a, b) in [(&mut worst.pos, e.pos), (&mut worst.nrm, e.nrm), (&mut worst.uv, e.uv), (&mut worst.uv_long, e.uv_long), (&mut worst.col, e.col)] {
                *a = a.max(b);
            }
        }
        // every triangle of the near parts, as often as it is drawn
        let mut want = 0;
        for n in near(&g) {
            let nd = &g.list("nodes")[n.node];
            let Some(m) = nd.get("mesh").map(num) else { continue };
            let t: usize = g.list("meshes")[m]["primitives"].as_array().unwrap().iter().map(|p| num(&g.list("accessors")[num(&p["indices"])]["count"]) / 3).sum();
            want += t * nd.pointer("/extensions/EXT_mesh_gpu_instancing/attributes/TRANSLATION").map_or(1, |a| num(&g.list("accessors")[num(a)]["count"]));
        }
        println!("{id}: {} files, {tris} triangles, {} left in the model; at worst {:.3} mm, {:.3} degrees, {:.3} texel ({:.3} on pieces over two repeats long), {:.2} of 255", made.len(), large.idx.len() / 3, worst.pos, worst.nrm, worst.uv, worst.uv_long, worst.col);
        assert_eq!(tris + large.idx.len() / 3, want, "{id}: triangles");
        // (a normal in 8 bits an axis turns by half a degree at worst; half floats are a texel fine up to two repeats of
        // a scan from nought, two and four past that, where the piece is metres long and nobody sees which plank it is)
        assert!(worst.pos < 1.0 && worst.nrm < 0.6 && worst.uv < 1.0 && worst.uv_long < 4.0 && worst.col <= 0.51, "{id}: {worst:?}");
        let count = |g: &Glb| g.list("meshes").iter().flat_map(|m| m["primitives"].as_array().unwrap()).map(|p| num(&g.list("accessors")[num(&p["indices"])]["count"]) / 3).sum::<usize>();
        let (a, b) = (Glb::read(&rest(&g)).unwrap(), Glb::read(&rest(&with(&g, "fittings_large", &large))).unwrap());
        assert!(near(&b).is_empty());
        assert_eq!(count(&b), count(&a) + large.idx.len() / 3);
    }
}
