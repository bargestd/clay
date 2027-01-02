//! The insides of the city's vehicles, made for each body from one kit of parts and a design (docs/research/car-interiors): the parts laid out (`kit.rs`), fitted
//! to the body's own skin and glass (`fit.rs`), their shadow baked in, packed in the vehicles' own vertex (24 bytes, tools/npc/carpack.py). Run by the packer and,
//! in the car editor and the playground, once for the car on show; never in a frame.
pub mod design;
pub mod fit;
pub mod json;
pub mod kit;
pub mod fair;
pub mod mend;
pub mod mesh;
pub mod plan;
use accra_bounce::bvh::Scene;
use design::Design;
use fit::*;
use mesh::*;
use wasm_bindgen::prelude::*;

pub const VERTEX: usize = 24;
pub struct Made { pub mesh: Mesh, pub shade: Vec<f32> }

pub fn make(body: &Body, f: &Fit, d: &Design, seats: &[u8], light: bool) -> Made {
    let van = f.van;
    let mut k = kit::Kit::new(body, f, d, seats, light);
    let last = f.rows.last().copied().unwrap_or(f.hip[0]);
    let boot = if f.cab { f.boot } else { last - if van { 0.42 } else { 0.27 } };
    k.floor(if van { f.boot } else { boot });
    k.doors();
    if f.bus() { k.bus(); } else { k.quarters(if van { f.boot + 0.06 } else { boot + 0.02 }, f.hip[0] + 0.3); }
    k.roof();
    k.dash();
    if d.console.is_some() { k.console(); } else { k.stack(); }
    k.wheel();
    let w = if van { 0.47 } else { 0.505 };
    let front = if van { 0.24 } else { 0.33 };
    for s in [1.0f32, -1.0] {
        if s < 0.0 && f.bus() { continue; }
        // (a van's passengers share a seat for two, from beside the driver's to the door)
        if s < 0.0 && d.double { let (a, e) = (-(f.hip[2].abs() - 0.5 * w) + 0.05, f.half - 0.055); let one = (0.5 * (e - a)).min(0.45); for j in 0..2 { k.seat([f.hip[0], f.hip[1], e - one * (j as f32 + 0.5)], one - 0.004, 0.56, front, 2, 1); } continue; }
        k.seat([f.hip[0], f.hip[1], f.hip[2] * s], w, 0.56, front, 2, 0);
    }
    if f.bus() { k.rows(); } else if van {
        // the rows: two places on the driver's side, one on the door's; the last goes right across
        let n = f.rows.len();
        for (j, &x) in f.rows.iter().enumerate() {
            let hip = f.floor + 0.44; let e = f.half - 0.13;
            // (the last row's places share the width between them: put at the others' distance they stood in one another)
            let last = j + 1 == n; let gap = (2.0 * e / 4.0).min(0.445); let wide = if last { gap - 0.01 } else { 0.43 };
            let at: Vec<f32> = if last { (0..4).map(|q| (q as f32 - 1.5) * gap).collect() } else { vec![-e + 0.20, -e + 0.645, e - 0.20] };
            for z in at { k.seat([x, hip, z], wide, 0.56, 0.2, 1, 1); }
        }
    } else { for (j, &x) in f.rows.iter().enumerate() { if j < d.chairs && j + 1 < f.rows.len() { for s in [1.0f32, -1.0] { k.seat([x, f.hip[1] + 0.01, f.hip[2] * s], w - 0.02, 0.56, 0.33, 2, 0); } } else { k.bench([x, f.hip[1] + 0.01, 0.0], 2.0 * f.half - 0.02); } } }
    if f.cab { k.wall(); } else { k.boot(boot); }
    let post = k.m.p.len(); k.posts(); let post = post..k.m.p.len();
    // (the windows' own strips are laid from the windows' edges, a finger in: held in from the skin besides, their corners went different ways and the Golf's pillar came to pieces)
    let own = k.m.p.len(); k.reveals(); let own = own..k.m.p.len();
    k.bay();
    let mut mesh = k.m; let stay: Vec<V> = mesh.p[own.clone()].to_vec();
    tuck(&mut mesh, body, f); mesh.p[own].copy_from_slice(&stay);
    let mut shade = bake(&mesh, body);
    // (a post between two doors is baked with both shut; it is looked at with one of them open)
    for s in &mut shade[post] { *s = s.max(0.45); }
    Made { mesh, shade }
}

/// nothing of an inside stands out of its body (31 Dec 2026: the dash's ends and the door panels' front corners did, at the foot of the windscreen's pillars, and the mirrors of the upright
/// cabs came through the glass): each corner well to a side is held in from the skin beside it, each one ahead of the seats from the skin ahead of it. The skin: the first face met on the
/// way out that is seen from its back. A small thing (a mirror) goes back whole, or it would be pressed flat
fn tuck(m: &mut Mesh, body: &Body, f: &Fit) {
    const IN: f32 = 0.012; const MOST: f32 = 0.32; const SMALL: f32 = 0.45; const BY: f32 = 0.05;
    // (`face`: how squarely it must be met. A windscreen's corner lies along the ray to the side: millimetres of depth were a third of a metre that way, and the pillar's lining hung across the glass)
    let skin = |s: &Scene, o: V, d: V, face: f32| -> f32 { let (mut o, mut z) = (o, 0.0); for _ in 0..16 { let Some(h) = s.hit(o, d, 2.5, 0, false) else { break }; z += h.t; let n = s.face[h.tri as usize].0; if dot(n, d) > face * dot(n, n).sqrt() { return z; } o = mad(o, d, h.t + 1e-4); z += 1e-4; } f32::MAX };
    // (what lies against a pane comes right up to it, or a slit is left along the window's foot)
    let one = |o: V, d: V| (skin(&body.solid, o, d, 0.02) - IN).min(skin(&body.glass, o, d, if d[2].abs() > 0.9 { 0.3 } else { 0.02 }) - 0.003);
    // (a crack between the glass and the roof or the wing lets a ray out: the skin on either side of it, then)
    let out = |o: V, d: V, a: usize, b: usize| { let x = one(o, d); if x < 9.0 { return x; } let mut x = f32::MAX; for (k, by) in [(a, BY), (a, -BY), (b, BY), (b, -BY), (a, 2.0 * BY), (a, -2.0 * BY)] { let mut q = o; q[k] += by; x = x.min(one(q, d)); } x };
    // behind the seats: what stands as far back as the body goes (a cab's wall)
    for v in 0..m.p.len() {
        let p = m.p[v]; let from = f.hip[0] - 0.25; if m.st[v].when != 0 || m.st[v].panel > 0 || p[0] > from - 0.1 { continue; }
        let x = from - p[0] - out([from, p[1], p[2] * 0.93], [-1.0, 1e-4, 1e-4], 1, 2); if x > 0.0 && x < MOST { m.p[v][0] += x; }
    }
    // ahead: by pieces
    let mut up: Vec<u32> = (0..m.p.len() as u32).collect();
    fn top(up: &mut [u32], mut a: u32) -> u32 { while up[a as usize] != a { up[a as usize] = up[up[a as usize] as usize]; a = up[a as usize]; } a }
    let mut at: std::collections::HashMap<[i32; 3], u32> = Default::default();
    for v in 0..m.p.len() { let k = m.p[v].map(|x| (x * 5000.0).round() as i32); let a = *at.entry(k).or_insert(v as u32); let (a, b) = (top(&mut up, a), top(&mut up, v as u32)); up[b as usize] = a; }
    for g in 0..3 { for t in m.i[g].chunks_exact(3) { let a = top(&mut up, t[0]); for &v in &t[1..] { let b = top(&mut up, v); up[b as usize] = a; } } }
    // (the inside mirror's glass goes with its housing: moved each by its own need, the C63's was 3 mm behind it and the mirror black)
    for v in (0..m.p.len()).filter(|&v| m.st[v].part == 9) { let q = m.p[v]; let by = (0..m.p.len()).filter(|&o| m.st[o].part != 9).map(|o| { let d = sub(m.p[o], q); (dot(d, d), o) }).min_by(|a, b| a.0.total_cmp(&b.0));
        if let Some((d, o)) = by { if d < 0.03 * 0.03 { let (a, b) = (top(&mut up, o as u32), top(&mut up, v as u32)); up[b as usize] = a; } } }
    let mut size: std::collections::HashMap<u32, (V, V, f32)> = Default::default(); let mut over = vec![0.0f32; m.p.len()];
    for v in 0..m.p.len() {
        let p = m.p[v]; let q = size.entry(top(&mut up, v as u32)).or_insert(([f32::MAX; 3], [f32::MIN; 3], 0.0)); for k in 0..3 { q.0[k] = q.0[k].min(p[k]); q.1[k] = q.1[k].max(p[k]); }
        let from = f.hip[0] + 0.25; if m.st[v].when == 2 || p[1] < f.belt - 0.25 || p[0] < from + 0.1 { continue; }
        let x = p[0] - (from + out([from, p[1], p[2]], [1.0, 1e-4, 1e-4], 1, 2)); if x > 0.0 && x < MOST { over[v] = x; q.2 = q.2.max(x); }
    }
    for v in 0..m.p.len() { let q = size[&top(&mut up, v as u32)]; let small = (0..3).all(|k| q.1[k] - q.0[k] < SMALL); m.p[v][0] -= if small { q.2 } else if m.st[v].wheel { 0.0 } else { over[v] }; }
    for v in 0..m.p.len() {
        let (p, st) = (m.p[v], m.st[v]); let from = 0.45 * f.half; if st.when == 2 || st.wheel || p[2].abs() < from + 0.05 { continue; }
        let s = p[2].signum(); let (o, d) = ([p[0], p[1], from * s], [1e-4, 1e-4, s]);
        // (a door's panel by its own door, seen from outside, and its glass: the Range Rover has an old lining 30 cm in, and its panel was pressed in behind that)
        let own = f.doors.iter().find(|q| q.panel + 1 == st.panel && q.side == s).and_then(|q| q.out(p[0], p[1]).or_else(|| [(BY, 0.0), (-BY, 0.0), (0.0, BY), (0.0, -BY)].iter().filter_map(|b| q.out(p[0] + b.0, p[1] + b.1)).reduce(f32::min)));
        let far = match own { Some(z) => (z - IN).min(from + skin(&body.glass, o, d, 0.3) - 0.003), None => from + out(o, d, 0, 1) };
        let z = p[2].abs() - far; if z > 0.0 && z < MOST { m.p[v][2] -= s * z; }
    }
}

/// how much of what is round each corner is open: rays the way it faces, what they meet near by counting for more; the doors open, the glass out
fn bake(m: &Mesh, body: &Body) -> Vec<f32> {
    let mut pos: Vec<f32> = vec![];
    for g in 0..2 { for &i in &m.i[g] { pos.extend(m.p[i as usize]); } }
    let n = pos.len() / 9;
    let own = Scene::new(&pos, &vec![0.0; n * 3], &vec![0; n]);
    const RAYS: usize = 72; const FAR: f32 = 0.7;
    let dirs: Vec<V> = (0..RAYS).map(|k| { let (u, a) = ((k as f32 + 0.5) / RAYS as f32, k as f32 * 2.399_963); let r = u.sqrt(); [r * a.cos(), (1.0 - u).sqrt(), r * a.sin()] }).collect();
    (0..m.p.len()).map(|v| {
        let (n, st) = (m.n[v], m.st[v]);
        // (under the bonnet the shadow is the relief's own)
        if st.when == 2 { return 1.0; }
        let t = unit(cross(n, if n[1].abs() < 0.8 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] })); let b = cross(n, t);
        // (the ceiling's from under its visors and lamps: a corner of it beside one would draw a wedge of shadow down to the next)
        let o = mad(m.p[v], n, if n[1] < -0.6 && !st.wheel && st.part == 10 { 0.035 } else { 0.006 });
        let mut open = 0.0;
        for d in &dirs {
            let w = add(add(mul(t, d[0]), mul(n, d[1])), mul(b, d[2]));
            let mut near = own.hit(o, w, FAR, 0, false).map_or(FAR, |h| h.t);
            // (what is seen only with the boot open is dark only as far as it is with the boot open)
            if near > 0.05 && !(st.when == 1 && w[0] < -0.2) { if let Some(h) = body.solid.hit(o, w, near, 1, false) { near = near.min(h.t.max(0.05)); } }
            open += (near / FAR).powf(0.55);
        }
        (open / RAYS as f32).clamp(0.0, 1.0)
    }).collect()
}

/// the body as it is drawn round its new inside
pub fn shell(m: &Mesh, body: &Body, f: &Fit) -> Vec<u32> {
    let mut pos: Vec<f32> = vec![]; for g in 0..2 { for &i in &m.i[g] { pos.extend(m.p[i as usize]); } }
    let n = pos.len() / 9; let own = Scene::new(&pos, &vec![0.0; n * 3], &vec![0; n]);
    let (h, e, last) = (f.hip, f.hip[1] + 0.62, f.rows.last().copied().unwrap_or(f.hip[0]));
    let mut eyes = vec![[h[0] + 0.05, e, h[2]], [h[0] + 0.05, e, -h[2]], [h[0] + 0.35, f.belt + 0.1, 0.0], [h[0] + 0.45, f.belt - 0.25, h[2] * 0.35], [h[0] + 0.45, f.belt - 0.25, -h[2] * 0.35], [f.boot + 0.25, f.belt - 0.12, 0.0], [f.boot + 0.2, f.belt + 0.2, 0.0]];
    for &x in &f.rows { for z in [-0.5, 0.0, 0.5] { eyes.push([x + 0.1, e, z * f.half]); } }
    let _ = last;
    // (and from an open door, down at the pedals)
    for s in [-1.0, 1.0] { eyes.push([h[0] + 0.2, f.belt - 0.1, s * (f.half + 0.45)]); eyes.push([h[0] - 0.2, f.belt + 0.1, s * (f.half + 0.7)]); eyes.push([h[0] - 0.9, f.belt + 0.45, s * (f.half + 1.25)]); eyes.push([h[0] - 0.6, f.belt + 0.35, s * (f.half + 1.7)]); }
    body.shell(&own, &eyes, ([f.boot - 0.1, f.floor - 0.15, -f.half - 0.2], [f.cowl + 0.12, f.roof + 0.05, f.half + 0.2]), f.half, &f.doors, &[f.hip, [f.hip[0], f.hip[1], -f.hip[2]]])
}

/// in the vehicles' vertex: place f32 x 3, direction i8 x 3, part, colour u8 x 4 (white, or a flat part's numbers: Kit::bay; its last the shadow, whose lowest bit is the panel's high one), place on
/// the sheet u16 x 2. The parts that show only with the boot or the bonnet open come last in the index
pub fn pack(m: &Made, v: &mut Vec<u8>, i: &mut Vec<u32>) -> [usize; 3] {
    for k in 0..m.mesh.p.len() {
        let (p, n, uv, st) = (m.mesh.p[k], m.mesh.n[k], m.mesh.uv[k], m.mesh.st[k]);
        for a in p { v.extend(a.to_le_bytes()); }
        for a in n { v.push((a * 127.0).round() as i8 as u8); }
        let part = if st.wheel { 128 | 96 | st.part } else if st.panel > 0 { let k = st.panel; st.part + 32 * (if k > 3 { k - 3 } else { k }) } else { st.part };
        v.push(part);
        let a = (m.shade[k] * 255.0).round() as u8 & 252 | (st.panel > 3) as u8;
        v.extend(m.mesh.c[k]); v.push(a);
        for a in uv { v.extend(((a * 65535.0).round() as u16).to_le_bytes()); }
    }
    let mut ends = [0; 3];
    for g in 0..3 { i.extend(&m.mesh.i[g]); ends[g] = i.len(); }
    ends
}

/// the numbers a vehicle comes with, in a row (src/npc/cabin.ts writes them): its cabin's box 7, hip 3, floor, wheel 7, boot, bonnet 4 (its back, its front, half
/// width, 0), what is behind the seats (0 a boot, 1 a van's hold, 2 a wall), how many rows and their x
pub fn fit(k: &[f32], doors: &[f32], body: &Body) -> Fit {
    let n = k[24] as usize;
    let mut f = Fit { cowl: k[0], tail: k[1], roof_x: (k[2], k[3]), belt: k[4], roof: k[5], half: k[6], hip: [k[7], k[8], k[9]], floor: k[10], wheel: [k[11], k[12], k[13]], face: unit([k[14], k[15], k[16]]), rim: k[17], boot: k[18],
        bonnet: [k[19], k[20], k[21], k[22]], van: k[23] == 1.0, cab: k[23] == 2.0, rows: k[25..25 + n].to_vec(), ..Default::default() };
    if f.bus() { f.ways = body.ways(f.floor, f.boot, f.cowl); f.wheels = body.wheels.iter().map(|w| [w[0], w[1], w[2] - mend::swing(w[0]) + 0.05, w[3]]).collect(); }
    // (each door: the panel, the side, whether it slides, its window's foot (one with no window has its panel to the others' height), how many corners its inner panel's path has as it was drawn, the corners)
    let mut i = 0;
    while i + 5 <= doors.len() { let n = doors[i + 4] as usize; let path: Vec<[f32; 2]> = (0..n).map(|q| [doors[i + 5 + q * 2], doors[i + 6 + q * 2]]).collect(); f.doors.extend(body.door(doors[i] as u8 + 1, doors[i + 1], if doors[i + 3] > 0.0 { doors[i + 3] } else { f.belt }, doors[i + 2] > 0.5, f.floor, &path)); i += 5 + n * 2; }
    f
}

#[wasm_bindgen]
pub struct Cabin { v: Vec<u8>, i: Vec<u32>, ends: [usize; 3], tally: String, shell: Vec<u32>, paths: Vec<f32> }
#[wasm_bindgen]
impl Cabin {
    /// `pos` three floats a vertex, `idx`, each vertex's part and the last byte of its colour: the body's packed level; `design`: its file as it stands (src/npc/cabins), and its seats'
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], idx: &[u32], part: &[u8], low: &[u8], numbers: &[f32], doors: &[f32], design: &str, seats: &[u8], light: bool) -> Result<Cabin, String> {
        let design = Design::read(design)?;
        let body = Body::new(pos, idx, part, low);
        let f = fit(numbers, doors, &body);
        let paths = f.doors.iter().flat_map(|d| [d.panel as f32, d.side, d.foot[0], d.foot[1], d.at.len() as f32, d.path.len() as f32].into_iter().chain(d.at.iter().chain(&d.path).flatten().copied()).collect::<Vec<_>>()).collect();
        let m = make(&body, &f, &design, seats, light);
        let shell = shell(&m.mesh, &body, &f);
        let (mut v, mut i) = (vec![], vec![]);
        let ends = pack(&m, &mut v, &mut i);
        Ok(Cabin { v, i, ends, shell, paths, tally: m.mesh.tally.iter().map(|(n, k)| format!("{n} {k}")).collect::<Vec<_>>().join("\n") })
    }
    /// the body's own corners to draw with it (Body::shell)
    pub fn shell(&self) -> Vec<u32> { self.shell.clone() }
    pub fn vertices(&self) -> Vec<u8> { self.v.clone() }
    pub fn indices(&self) -> Vec<u32> { self.i.clone() }
    /// where the always, the boot's and the bonnet's triangles end in the index
    pub fn ends(&self) -> Vec<u32> { self.ends.iter().map(|&x| x as u32).collect() }
    pub fn tally(&self) -> String { self.tally.clone() }
    /// each door: its panel, its side, its window's foot (its height at x = 0, its slope), how many corners its shape has and its inner panel's path, the corners of both
    pub fn paths(&self) -> Vec<f32> { self.paths.clone() }
}

/// A packed level mended (mend.rs): its vertices and corners in, the same out, with more of them. `lids`: mend.rs `lids`
/// a body's front, to put its badge on by hand
#[wasm_bindgen]
pub struct BodyFront(mend::Front);
#[wasm_bindgen]
impl BodyFront {
    #[wasm_bindgen(constructor)]
    pub fn new(vertices: &[u8], idx: &[u32]) -> BodyFront { BodyFront(mend::Front::new(vertices, idx)) }
    /// where a ray meets it (nothing: it does not)
    pub fn ray(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> Vec<f32> { self.0.ray([ox, oy, oz], [dx, dy, dz]).map_or(vec![], |h| h.0.to_vec()) }
    /// the badge alone, from its rows: packed vertices, three a triangle
    pub fn badge(&self, rows: &[f32]) -> Vec<u8> { let Some(b) = mend::badge(rows) else { return vec![] }; let (v, i, _) = mend::repack(&self.0.badge(&b), false); i.iter().flat_map(|&k| v[k as usize * VERTEX..(k as usize + 1) * VERTEX].to_vec()).collect() }
    /// the part under it: its top, its foot, and the height of its middle for a badge `tall`
    pub fn middle(&self, y: f32, z: f32, tall: f32) -> Vec<f32> { self.0.middle(y, z, tall).map_or(vec![], |m| m.to_vec()) }
}
#[wasm_bindgen]
pub struct MendedBody { v: Vec<u8>, i: Vec<u32>, ends: [usize; 3], tally: String }
#[wasm_bindgen]
impl MendedBody {
    #[wasm_bindgen(constructor)]
    pub fn new(vertices: &[u8], idx: &[u32], lids: &[f32]) -> MendedBody {
        let m = mend::mend(vertices, idx, &mend::lids(lids), mend::badge(lids), mend::middle_of(lids), mend::windows_of(lids), mend::eye_of(lids)); let (v, i, ends) = mend::repack(&m.ts, true);
        MendedBody { v, i, ends, tally: m.tally.iter().map(|(n, k)| format!("{n}:{k}")).collect::<Vec<_>>().join("\n") }
    }
    pub fn vertices(&self) -> Vec<u8> { self.v.clone() }
    pub fn indices(&self) -> Vec<u32> { self.i.clone() }
    /// where the always, the boot's and the bonnet's end in the index
    pub fn ends(&self) -> Vec<u32> { self.ends.iter().map(|&x| x as u32).collect() }
    pub fn tally(&self) -> String { self.tally.clone() }
}
