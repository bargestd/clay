//! The high-voltage grid (Kobina, 27 Dec 2026: "power grid lattice pylon ones and substations"): the page's half of it is
//! src/render/grid. Lines come in as the nodes the Power Line tool keeps; here they are laid out (line.rs), every tower's
//! model made once from its description (tower.rs), and on a refresh it is chosen what is drawn at which level, into lists
//! the page copies to its instance buffers through views of this memory.
//!
//! What is drawn (src/render/grid):
//!  - near: a kind's true sections, a draw a kind, in two cuts (mesh.rs coarsely): the first stretch in full, the rest lighter;
//!  - thin: everything drawn as strips, at any level: one table of strips (`strips`, a float texture), an instance says which
//!    run of it, at most `PIECE` strips of a run an instance, so every instance is full but a run's last. Three lists: the middle
//!    level where it is seen (it casts too), the middle level of what is near, for its shadow alone, and all else, which casts none;
//!  - wires: an instance each, bent in the shader; two draws, near and far.
use wasm_bindgen::prelude::*;
pub mod gear;
pub mod line;
pub mod mesh;
pub mod tower;
pub mod yard;
use line::*;
use mesh::*;

/// floats an instance: its matrix, then two vec4s
pub const INST: usize = 24;
/// floats a wire's instance
pub const WIRE: usize = 12;
/// texels (of four floats) a strip of the table
pub const TEXELS: usize = 3;
/// the most strips an instance draws
pub const PIECE: usize = 24;
/// the solid lists of a kind: near in full, near cut, near cut and giving way to the middle level, the middle level, the middle
/// level for its shadow alone
pub const LISTS: usize = 5;
/// how much of the near reach is in full
const FULL: f32 = 0.1;
/// levels as the shader knows them
const L_MID: f32 = 0.0;
const L_NEAR: f32 = 1.0;
const L_FAR: f32 = 2.0;
/// how much of the middle reach a yard's small solid parts have (src/render/grid SOLID, the same)
const SMALL: f32 = 0.3;
/// how far the camera goes between two refreshes (src/render/grid), and that and a little (m)
const REFRESH: f32 = 8.0;
const SLACK: f32 = 12.0;
/// physics: as the masts' (wasm/accra-masts PRIM, P_FIXED); lights: LIGHT_REC
pub const PRIM: usize = 14;
const P_FIXED: f32 = 12.0;

const K_STRING: u32 = 1000;
const K_SPACER: u32 = 1100;
const K_DAMPER: u32 = 1101;
/// a yard's things (gear.rs Gear); buildings and trenches by their size in half metres
const K_GEAR: u32 = 2000;
const K_BUILDING: u32 = 1 << 24;
const K_TRENCH: u32 = 2 << 24;

#[derive(Clone, Copy, Default)]
struct Run { base: u32, n: u32 }
struct Kind { key: u32, q: f32, h: f32, r: f32, near: Run, mid: Run, far: Run, solids: Vec<(P, P)>, solid_mid: bool,
    /// how much of the towers' reach it has: small things go sooner
    reach: f32 }
/// a thing that stands: what, its matrix (columns, metres), its foot and height, age and its own number
struct Item { kind: u32, m: [f32; 16], h: f32, r: f32, age: f32, seed: f32, top: f32, paint: f32 }

/// how far one yard (its record: yard.rs HEAD and EDITs) will reach, before it stands: its rectangle, then its floor's
#[wasm_bindgen]
pub fn yard_rect(rec: &[f32]) -> Vec<f32> {
    if rec.len() < yard::HEAD { return Vec::new(); }
    let y = yard::read(rec).0;
    y.rect.into_iter().chain(y.floor).collect()
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Grid {
    kinds: Vec<Kind>,
    table: Vec<f32>,
    items: Vec<Item>,
    laid: Laid,
    yards: Vec<yard::Yard>,
    yard_items: Vec<Item>,
    /// whose each of them is: its yard and its part (yard.rs Thing part)
    yard_of: Vec<(u32, u32)>,
    leads: Vec<Wire>,
    /// what is in reach, nearest first, and how near each kind comes (`order`)
    row: Vec<(f32, u32)>,
    least: Vec<f32>,
    bodies: Vec<gear::Body>,
    /// lists: LISTS for each kind
    solid: Vec<Vec<f32>>,
    thin: [Vec<f32>; 3],
    wire: [Vec<f32>; 2],
    version: u32,
}

fn model(key: u32, bodies: &[gear::Body]) -> Model {
    match key {
        k if k >= K_TRENCH => gear::trench((k - K_TRENCH) as f32 * 0.5),
        k if k >= K_BUILDING => gear::building((k >> 12 & 0xfff) as f32 * 0.5, (k & 0xfff) as f32 * 0.5),
        k if k == K_GEAR + gear::Gear::Gatehouse as u32 => gear::gatehouse(),
        k if k >= K_GEAR => gear::make(gear::Gear::of(k - K_GEAR), bodies),
        K_SPACER => tower::spacer(),
        K_DAMPER => tower::damper(),
        k if k >= K_STRING => tower::string(((k - K_STRING) / 2) as usize, (k - K_STRING) % 2 == 1),
        k => tower::make(tower::Shape::of(k / 64), k / 32 % 2 == 1, (k % 32) as i32 - 8),
    }
}
fn tower_key(s: tower::Shape, pull: bool, step: i32) -> u32 { s as u32 * 64 + if pull { 32 } else { 0 } + (step + 8) as u32 }

#[wasm_bindgen]
impl Grid {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Grid { Grid::default() }

    fn kind(&mut self, key: u32) -> u32 {
        if let Some(i) = self.kinds.iter().position(|k| k.key == key) { return i as u32; }
        let m = model(key, &self.bodies);
        let (h, r) = m.bounds();
        let table = &mut self.table;
        let mut run = |s: Vec<[f32; 12]>| { let base = (table.len() / 4 / TEXELS) as u32; let n = s.len() as u32; s.into_iter().for_each(|s| table.extend(s)); Run { base, n } };
        let strip = |s: &Strip| [s.a[0], s.a[1], s.a[2], s.r, s.b[0], s.b[1], s.b[2], s.r, 1.0, s.mat as f32, s.fl as f32, 0.0];
        let mut mid: Vec<[f32; 12]> = m.mstrips.iter().map(strip).collect();
        // (a tower's concrete stubs, as strips, so the middle level needs no solid mesh of its own)
        if key < K_STRING { for (c, _) in &m.solids { if c[0].abs() > 0.5 && c[2].abs() > 0.5 && c[1] < 1.5 { mid.push([c[0], -2.4, c[2], 0.42, c[0], 0.38, c[2], 0.27, 1.0, mat::CONCRETE as f32, 0.0, 0.0]); } } }
        let near = run(m.nstrips.iter().map(strip).collect());
        let mid = run(mid);
        let far = run(m.far.iter().map(|s| [s.a[0], s.a[1], s.a[2], s.ra, s.b[0], s.b[1], s.b[2], s.rb, s.dens, s.mat as f32, 1.0, 0.0]).collect());
        // (0.6 is the yards' small devices alone: src/render/grid THIN knows them by it. A big transformer keeps the whole reach)
        let reach = if key >= K_GEAR + gear::Gear::TxSmall as u32 && key < K_BUILDING { 0.6 } else if key >= K_GEAR { 1.0 } else if key >= K_SPACER { 0.45 } else if key >= K_STRING { 0.8 } else { 1.0 };
        self.kinds.push(Kind { key, q: m.unit(), h, r, near, mid, far, solids: m.solids, solid_mid: key >= K_GEAR && !m.mid.v.is_empty(), reach });
        self.version += 1;
        self.kinds.len() as u32 - 1
    }

    /// every line, all of them each time: line.rs HEAD and NODE floats, and each span's ground (SAMPLES)
    pub fn set_lines(&mut self, recs: &[f32], ground: &[f32]) {
        let mut l = Laid::default();
        lay(recs, ground, &mut l);
        self.items.clear();
        for (t, age) in l.towers.iter().zip(&l.ages) {
            let Some(s) = t.shape else { continue };
            let k = self.kind(tower_key(s, t.pull, t.step));
            let (sn, c) = t.turn.sin_cos();
            let it = self.item(k, t.at, [-sn, 0.0, -c], [c, 0.0, -sn], *age);
            self.items.push(it);
        }
        for s in &l.strings {
            let k = self.kind(K_STRING + s.size as u32 * 2 + s.pull as u32);
            let x = norm([s.z[2], 0.0, -s.z[0]]);
            let it = self.item(k, s.at, x, s.z, s.age);
            self.items.push(it);
        }
        if l.wires.iter().any(|w| w.dressed) { self.kind(K_SPACER); self.kind(K_DAMPER); }
        self.laid = l;
        // (the lists sized here to the most there can be of the towers' and strings', so a refresh seldom allocates)
        self.solid.resize_with(self.kinds.len() * LISTS, Vec::new);
    }
    fn item(&self, kind: u32, at: P, x: P, z: P, age: f32) -> Item {
        let y = cross(z, x);
        let k = &self.kinds[kind as usize];
        let seed = ((at[0] * 12.9898 + at[2] * 78.233 + at[1] * 3.7).sin() * 43758.547).rem_euclid(1.0);
        Item { kind, m: [x[0], x[1], x[2], 0.0, y[0], y[1], y[2], 0.0, z[0], z[1], z[2], 0.0, at[0], at[1], at[2], 1.0], h: k.h, r: k.r, age, seed, top: k.h, paint: -1.0 }
    }

    /// the big transformers' bodies (public/grid/gear.bin), before a yard that has one
    pub fn set_bodies(&mut self, b: &[u8]) { self.bodies = gear::bodies(b); }
    /// every yard, all of them each time: yard.rs HEAD floats and its EDITs
    pub fn set_yards(&mut self, recs: &[f32]) {
        self.yards.clear();
        let mut i = 0;
        while i + yard::HEAD <= recs.len() { let (y, n) = yard::read(&recs[i..]); i += n; self.yards.push(y); }
        self.settle(&[]);
    }
    /// what stands in the yards on the ground under each, not at its yard's one height: the ground there, in the order of
    /// `things` (none: all at their yard's). What hangs between two goes from the one's height to the other's
    pub fn settle(&mut self, ground: &[f32]) {
        self.yard_items.clear(); self.yard_of.clear(); self.leads.clear();
        let mut n = 0;
        let yards = std::mem::take(&mut self.yards);
        let mut column: Vec<(f32, f32)> = Vec::new();
        let mut last = (0u32, 0u32);
        for (yi, y) in yards.iter().enumerate() {
            let (sn, c) = y.turn.sin_cos();
            let to = |u: f32, h: f32, v: f32| -> P { [y.at[0] + c * u - sn * v, y.at[1] + h, y.at[2] - (sn * u + c * v)] };
            let feet: Vec<f32> = (0..y.things.len()).map(|k| ground.get(n + k).map_or(0.0, |g| g - y.at[1])).collect();
            n += y.things.len();
            for (t, &foot) in y.things.iter().zip(&feet) {
                // (what the thing before it came to: a gantry is several)
                self.yard_of.resize(self.yard_items.len(), last);
                last = (yi as u32, t.part);
                let (s, k) = (y.turn + t.turn).sin_cos();
                let (x, z) = ([k, 0.0, -s], [s, 0.0, k]);
                let at = to(t.u, foot, t.v);
                if t.gear == gear::Gear::Gantry161 {
                    // (the line's own column and beam; a column two bays share stands once; its strings hang from the beam)
                    let (kc, kb, ks) = (self.kind(tower_key(tower::Shape::Column, true, 0)), self.kind(tower_key(tower::Shape::Beam, true, 0)), self.kind(K_STRING));
                    for e in [0.5f32, -0.5] { let p = add(at, mul(x, e * tower::BEAM)); if column.iter().any(|q| (q.0 - p[0]).hypot(q.1 - p[2]) < 0.5) { continue; } column.push((p[0], p[2])); let it = self.item(kc, p, x, z, y.age); self.yard_items.push(it); }
                    let it = self.item(kb, add(at, [0.0, 11.9, 0.0]), x, z, y.age); self.yard_items.push(it);
                    for p in [-1.0f32, 0.0, 1.0] { let it = self.item(ks, add(at, add(mul(x, p * tower::PHASE), [0.0, 12.0, 0.0])), x, z, y.age); self.yard_items.push(it); }
                    continue;
                }
                let half = |v: f32| (v * 2.0).round() as u32;
                let key = match t.gear { gear::Gear::Building => K_BUILDING | half(t.size[0]) << 12 | half(t.size[1]), gear::Gear::Trench => K_TRENCH + half(t.size[0]), g => K_GEAR + g as u32 };
                let kd = self.kind(key);
                let mut it = self.item(kd, at, x, z, y.age);
                // (his transformers' paint: theirs alone, not the stands')
                if matches!(t.gear, gear::Gear::TxFins | gear::Gear::TxFans | gear::Gear::TxSmall) { it.paint = y.paint; }
                self.yard_items.push(it);
            }
            // (an end is held by the thing nearest it)
            let held = |p: P| y.things.iter().zip(&feet).filter(|(t, _)| t.gear != gear::Gear::Trench).min_by(|a, b| (a.0.u - p[0]).hypot(a.0.v - p[2]).total_cmp(&(b.0.u - p[0]).hypot(b.0.v - p[2]))).map_or(0.0, |(_, f)| *f);
            for l in &y.leads { let (a, b) = (to(l.a[0], l.a[1] + held(l.a), l.a[2]), to(l.b[0], l.b[1] + held(l.b), l.b[2])); self.leads.push(Wire { a, b, sag: l.sag, r: l.r, mat: l.mat, twin: false, side: [0.0; 3], dressed: false, age: y.age }); }
        }
        self.yard_of.resize(self.yard_items.len(), last);
        self.yards = yards;
        self.solid.resize_with(self.kinds.len() * LISTS, Vec::new);
    }
    /// the gantries lines are pulled to: x, y, turn (from east), kind of node (line.rs PORTAL), yard, column (6 floats each)
    pub fn gates(&self) -> Vec<f32> { self.yards.iter().enumerate().flat_map(|(k, y)| { let (s, c) = y.turn.sin_cos(); y.gates.iter().flat_map(move |g| [y.at[0] + c * g.0 - s * g.1, -y.at[2] + s * g.0 + c * g.1, y.turn + std::f32::consts::FRAC_PI_2, PORTAL + y.small as u32 as f32, k as f32, g.2 as f32]) }).collect() }
    /// what stands in the yards: x, y, turn, gear, part, yard (6 floats each)
    pub fn things(&self) -> Vec<f32> { self.yards.iter().enumerate().flat_map(|(k, y)| { let (s, c) = y.turn.sin_cos(); y.things.iter().flat_map(move |t| [y.at[0] + c * t.u - s * t.v, -y.at[2] + s * t.u + c * t.v, y.turn + t.turn, t.gear as u32 as f32, t.part as f32, k as f32]) }).collect() }
    /// how far each yard reaches in its own frame: least u and v, most u and v
    pub fn rects(&self) -> Vec<f32> { self.yards.iter().flat_map(|y| y.rect).collect() }
    /// where each yard's gravel lies, the same way
    pub fn floors(&self) -> Vec<f32> { self.yards.iter().flat_map(|y| y.floor).collect() }

    /// what is drawn at which level: `view` viewCull.pack's 33 floats; the camera (three's axes); the near reach, the
    /// middle one, the towers' far one, the wires' (m)
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, mid: f32, far: f32, wires: f32, casts: bool) {
        let vw = View::of(view);
        for l in self.solid.iter_mut().chain(&mut self.thin).chain(&mut self.wire) { l.clear(); }
        let cam = [cx, cy, cz];
        // (nearest first: what is behind is then never shaded)
        self.row.clear();
        self.least.clear(); self.least.resize(self.kinds.len(), 1e9);
        let own = self.items.len();
        for (i, it) in self.items.iter().chain(&self.yard_items).enumerate() { let d = dist(it.m[12], it.m[13], it.m[14], it.h, cam); if d < far.max(wires) + SLACK { self.row.push((d, i as u32)); } }
        self.row.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for &(d, i) in &self.row {
            let it = if (i as usize) < own { &self.items[i as usize] } else { &self.yard_items[i as usize - own] };
            let k = &self.kinds[it.kind as usize];
            let (x, y, z) = (it.m[12], it.m[13], it.m[14]);
            let tower = k.key < K_STRING || k.key >= K_GEAR;
            let (n, m) = (near * k.reach, if tower { mid } else { wires });
            let end = if tower { far } else { wires };
            if d > end + SLACK { continue; }
            let c = [x + it.m[4] * it.h * 0.5, y + it.m[5] * it.h * 0.5, z];
            if !vw.keeps(c[0], c[1], c[2], (it.h * 0.5).hypot(it.r) + 1.0, if d < mid && tower { it.h } else { 0.0 }) { continue; }
            // (in the view at all, not kept for its shadow alone)
            let seen = vw.sees(c[0], c[1], c[2], (it.h * 0.5).hypot(it.r) + 1.0);
            let at = it.kind as usize * LISTS;
            if seen { self.least[it.kind as usize] = self.least[it.kind as usize].min(d); }
            // (in full or cut while nothing of it can start to give way before the next refresh)
            if seen && d < n + SLACK { push(&mut self.solid[at + if d > 0.85 * n - REFRESH { 2 } else { (d > near * FULL + REFRESH) as usize }], it, k.q, [L_NEAR, k.q, k.reach, it.top]); }
            // (nothing of the middle level shows this near: src/render/grid gridNear)
            let show = seen && d > 0.85 * n - REFRESH;
            // (a yard's small feet and plates: gone where they are a pixel or two; the shader's too)
            let ms = if k.reach < 0.65 && k.reach > 0.55 { m * SMALL } else { m };
            if k.solid_mid && d < ms + SLACK && (show || casts) { push(&mut self.solid[at + if show { 3 } else { 4 }], it, k.q, [L_MID, k.q, k.reach, it.top]); }
            let mut thin = |list: usize, r: Run, level: f32| {
                let mut o = 0;
                while o < r.n { let n = (r.n - o).min(PIECE as u32); push(&mut self.thin[list], it, 1.0, [level + k.reach * 0.5, (r.base + o) as f32, n as f32, it.top]); o += n; }
            };
            if seen && d < n + SLACK { thin(2, k.near, L_NEAR); }
            if d < m + SLACK && (show || casts) { thin(if show { 0 } else { 1 }, k.mid, L_MID); }
            if seen && tower && d > mid - SLACK { thin(2, k.far, L_FAR); }
        }
        // the wires: near ones as they are, each of a pair; past where a pair is a pixel wide, one for both
        let pair = near * 4.0;
        let (sp, da) = (self.kinds.iter().position(|k| k.key == K_SPACER), self.kinds.iter().position(|k| k.key == K_DAMPER));
        for w in self.laid.wires.iter().chain(&self.leads) {
            let (m, l) = (mix(w.a, w.b, 0.5), len(sub(w.b, w.a)));
            // (the nearest point of the straight line, near enough)
            let ab = sub(w.b, w.a);
            let t = (dot(sub(cam, w.a), ab) / dot(ab, ab).max(1e-6)).clamp(0.0, 1.0);
            let d = len(sub(on(w, t), cam));
            if d > wires + SLACK || !vw.sees(m[0], m[1] - w.sag * 0.5, m[2], l * 0.5 + w.sag) { continue; }
            let mut put = |list: usize, off: P, r: f32| {
                let (a, b) = (add(w.a, off), add(w.b, off));
                self.wire[list].extend_from_slice(&[a[0], a[1], a[2], w.sag, b[0], b[1], b[2], r, w.mat as f32, w.age, l, 0.0]);
            };
            // (a yard's short lead: its curve is a few pixels but close by)
            if d < pair && (l > 25.0 || d < 14.0) {
                if w.twin { put(0, mul(w.side, 0.2), w.r); put(0, mul(w.side, -0.2), w.r); } else { put(0, [0.0; 3], w.r); }
            } else { put(1, [0.0; 3], if w.twin { w.r * 2.0 } else { w.r }); }
            // what is clamped to it: spacers every 45 m or so, a damper near each end
            let reach = near * 0.45 + SLACK;
            if !w.dressed || d > reach { continue; }
            let mut clip = |kind: Option<usize>, t: f32, off: P| {
                let Some(ki) = kind else { return };
                let p = add(on(w, t), off);
                if len(sub(p, cam)) > reach { return; }
                let dir = norm(add(ab, [0.0, -4.0 * w.sag * (1.0 - 2.0 * t), 0.0]));
                let x = norm([dir[2], 0.0, -dir[0]]);
                let y = cross(dir, x);
                let k = &self.kinds[ki];
                let it = Item { kind: ki as u32, m: [x[0], x[1], x[2], 0.0, y[0], y[1], y[2], 0.0, dir[0], dir[1], dir[2], 0.0, p[0], p[1], p[2], 1.0], h: 0.1, r: 0.3, age: w.age, seed: t, top: 0.1, paint: -1.0 };
                push(&mut self.solid[ki * LISTS + 2], &it, k.q, [L_NEAR, k.q, k.reach, 0.1]);
                if k.near.n > 0 { push(&mut self.thin[2], &it, 1.0, [L_NEAR + k.reach * 0.5, k.near.base as f32, k.near.n as f32, 0.1]); }
            };
            if w.twin { let n = (l / 45.0).round().max(1.0); for i in 1..n as usize { clip(sp, i as f32 / n, [0.0; 3]); } }
            for t in [1.4 / l, 1.0 - 1.4 / l] { if w.twin { clip(da, t, mul(w.side, 0.2)); clip(da, t, mul(w.side, -0.2)); } else { clip(da, t, [0.0; 3]); } }
        }
    }

    pub fn version(&self) -> u32 { self.version }
    pub fn kinds(&self) -> u32 { self.kinds.len() as u32 }
    pub fn kind_q(&self, k: usize) -> f32 { self.kinds[k].q }
    pub fn solid_count(&self, l: usize) -> u32 { (self.solid[l].len() / INST) as u32 }
    /// how near the nearest of a kind that is seen stands (m)
    pub fn nearest(&self, k: usize) -> f32 { self.least.get(k).copied().unwrap_or(1e9) }
    pub fn solid_ptr(&self, l: usize) -> *const f32 { self.solid[l].as_ptr() }
    pub fn thin_count(&self, l: usize) -> u32 { (self.thin[l].len() / INST) as u32 }
    pub fn thin_ptr(&self, l: usize) -> *const f32 { self.thin[l].as_ptr() }
    pub fn wire_count(&self, l: usize) -> u32 { (self.wire[l].len() / WIRE) as u32 }
    pub fn wire_ptr(&self, l: usize) -> *const f32 { self.wire[l].as_ptr() }
    pub fn table_ptr(&self) -> *const f32 { self.table.as_ptr() }
    /// strips in the table
    pub fn table_len(&self) -> u32 { (self.table.len() / 4 / TEXELS) as u32 }
    /// a kind's near mesh, made when it is first near: its vertices (12 bytes each), then `near_index`
    pub fn near_verts(&self, k: usize) -> Vec<i16> { pack(&model(self.kinds[k].key, &self.bodies).near, self.kinds[k].q) }
    /// the near mesh in its lighter cut
    pub fn cut_verts(&self, k: usize) -> Vec<i16> { pack(&coarsely(true, || model(self.kinds[k].key, &self.bodies)).near, self.kinds[k].q) }
    pub fn cut_index(&self, k: usize) -> Vec<u16> { coarsely(true, || model(self.kinds[k].key, &self.bodies)).near.i.iter().map(|i| *i as u16).collect() }
    pub fn mid_verts(&self, k: usize) -> Vec<i16> { pack(&model(self.kinds[k].key, &self.bodies).mid, self.kinds[k].q) }
    pub fn mid_index(&self, k: usize) -> Vec<u16> { model(self.kinds[k].key, &self.bodies).mid.i.iter().map(|i| *i as u16).collect() }
    pub fn near_index(&self, k: usize) -> Vec<u16> { model(self.kinds[k].key, &self.bodies).near.i.iter().map(|i| *i as u16).collect() }

    /// the towers as laid: x, y, foot, turn, shape (-1 a gantry), stout, steps, line, node, its height, reach, 0 (12 floats each)
    pub fn towers(&self) -> Vec<f32> {
        self.laid.towers.iter().flat_map(|t| {
            let h = t.shape.map_or(18.0, |s| s.height() + t.step as f32 * tower::EXT);
            [t.at[0], -t.at[2], t.at[1], t.turn, t.shape.map_or(-1.0, |s| s as u32 as f32), t.pull as u32 as f32, t.step as f32, t.line as f32, t.node as f32, h, if t.shape == Some(tower::Shape::Delta) { 9.6 } else { 4.5 }, 0.0]
        }).collect()
    }
    /// each span's lowest clearance (m)
    pub fn clearances(&self) -> Vec<f32> { self.laid.clear.clone() }
    /// the red lamps' places (three's axes)
    pub fn lamps(&self) -> Vec<f32> { self.laid.lamps.iter().flatten().copied().collect() }

    /// what of it lights, as src/render/lights/records.ts writes a light (20 floats): the yards' floodlights, the tops' red lamps
    pub fn lights(&self) -> Vec<f32> {
        let mut o = Vec::new();
        for it in &self.yard_items {
            let (flood, lamp) = (K_GEAR + gear::Gear::Flood as u32, K_GEAR + gear::Gear::Lamp as u32);
            let key = self.kinds[it.kind as usize].key;
            if key != flood && key != lamp { continue; }
            let w = |x: f32, y: f32, z: f32, p: f32| [0, 1, 2].map(|k| it.m[k] * x + it.m[4 + k] * y + it.m[8 + k] * z + it.m[12 + k] * p);
            // (a yard lamp's two 60 W heads as one, straight down)
            if key == lamp { let a = w(0.0, 7.95, 0.0, 1.0); o.extend_from_slice(&[a[0], a[1], a[2], 45.0, 0.0, -1.0, 0.0, 0.39, 4400.0, 4700.0, 5300.0, 0.5, 0.18, 0.0, 9.0, 0.0, 0.0, 0.0, 0.0, 0.0]); continue; }
            // (two 100 W LED heads as one light, tipped 22 degrees down: 24,000 lm)
            let (a, d) = (w(0.0, 8.85, 0.24, 1.0), w(0.0, -0.375, 0.927, 0.0));
            o.extend_from_slice(&[a[0], a[1], a[2], 80.0, d[0], d[1], d[2], 0.39, 8800.0, 9400.0, 10600.0, 0.82, 0.18, 0.0, 9.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        for p in &self.laid.lamps { o.extend_from_slice(&[p[0], p[1], p[2], 14.0, 0.0, 0.0, 0.0, -2.0, 130.0, 4.0, 1.0, 1.0, 0.1, 0.0, 9.0, 0.0, 0.0, 0.0, 0.0, 0.0]); }
        o
    }

    /// what a ray meets first, a click's: how far along, 1 right on it (0 a few pixels off), its line, its node (-1 a wire). Nothing met: empty
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> Vec<f32> {
        let (o, d) = ([ox, oy, oz], [dx, dy, dz]);
        let mut best: Option<[f32; 4]> = None;
        let mut keep = |b: [f32; 4]| if best.is_none_or(|a| b[1] > a[1] || (b[1] == a[1] && b[0] < a[0])) { best = Some(b) };
        for t in &self.laid.towers {
            let Some(shape) = t.shape else { continue };
            // (its legs, as wide as they stand; its head, as wide as its arms: boxes turned as it is)
            let (h, (s, c)) = (shape.height() + t.step as f32 * tower::EXT, t.turn.sin_cos());
            let turn = |v: [f32; 3]| [v[0] * -s - v[2] * c, v[1], v[0] * c - v[2] * s];
            let (a, b) = (turn([o[0] - t.at[0], o[1] - t.at[1], o[2] - t.at[2]]), turn(d));
            for (w, l, y0, y1) in [(h * 0.09, h * 0.09, 0.0, h * 0.6), (if shape == tower::Shape::Delta { 10.0 } else { 5.0 }, 1.2, h * 0.6, h)] {
                let (mut near, mut far) = (0.0f32, f32::MAX);
                for (p, v, lo, hi) in [(a[0], b[0], -w, w), (a[1], b[1], y0, y1), (a[2], b[2], -l, l)] {
                    let (m, n) = ((lo - p) / v, (hi - p) / v);
                    near = near.max(m.min(n)); far = far.min(m.max(n));
                }
                if near <= far { keep([near, 1.0, t.line as f32, t.node as f32]); }
            }
        }
        const CHORDS: usize = 16;
        for w in &self.laid.wires {
            let at = |k: usize| { let u = k as f32 / CHORDS as f32; [w.a[0] + (w.b[0] - w.a[0]) * u, w.a[1] + (w.b[1] - w.a[1]) * u - 4.0 * w.sag * u * (1.0 - u), w.a[2] + (w.b[2] - w.a[2]) * u] };
            for k in 0..CHORDS {
                let (p, q) = (at(k), at(k + 1));
                // (the nearest the ray comes to the chord)
                let (e, r) = ([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [o[0] - p[0], o[1] - p[1], o[2] - p[2]]);
                let dot = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
                let (ee, de, rd, re) = (dot(e, e).max(1e-9), dot(d, e), dot(r, d), dot(r, e));
                let u = ((re - rd * de) / (ee - de * de).max(1e-6)).clamp(0.0, 1.0);
                let s = (u * de - rd).max(0.0);
                let v = [r[0] + d[0] * s - e[0] * u, r[1] + d[1] * s - e[1] * u, r[2] + d[2] * s - e[2] * u];
                let off = dot(v, v).sqrt();
                if off >= (s * 0.005).max(0.3) { continue; }
                // (whose it is: the tower nearest its end)
                let far = |t: &&line::Tower| ((t.at[0] - w.a[0]).powi(2) + (t.at[2] - w.a[2]).powi(2)).min((t.at[0] - w.b[0]).powi(2) + (t.at[2] - w.b[2]).powi(2));
                if let Some(t) = self.laid.towers.iter().min_by(|a, b| far(a).total_cmp(&far(b))) { keep([s, if off < (s * 0.002).max(0.12) { 1.0 } else { 0.0 }, t.line as f32, -1.0]); }
            }
        }
        best.map_or(Vec::new(), |b| b.to_vec())
    }

    /// the box round a part of a yard on the map (three's axes: least, most), or round all of it (`part` below 0)
    pub fn yard_box(&self, yard: u32, part: i32) -> Vec<f32> {
        let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
        for (it, &(y, p)) in self.yard_items.iter().zip(&self.yard_of) {
            if y != yard || (part >= 0 && p != part as u32) { continue; }
            let k = &self.kinds[it.kind as usize];
            let w = (it.r * 0.5).min(0.6);
            let mut take = |c: P, h: P| for a in 0..3 {
                let (at, reach) = ((0..3).map(|b| it.m[4 * b + a] * c[b]).sum::<f32>() + it.m[12 + a], (0..3).map(|b| (it.m[4 * b + a] * h[b]).abs()).sum::<f32>());
                lo[a] = lo[a].min(at - reach); hi[a] = hi[a].max(at + reach);
            };
            take([0.0, it.h * 0.5, 0.0], [w, it.h * 0.5, w]);
            for (c, h) in &k.solids { take(*c, *h); }
        }
        if lo[0] > hi[0] { return Vec::new(); }
        [lo, hi].concat()
    }

    /// what in a yard a ray meets first, a click's: how far along, its yard, its part. Nothing met: empty
    #[allow(clippy::too_many_arguments)]
    pub fn pick_yard(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> Vec<f32> {
        const PAD: f32 = 0.12;
        // (right on something solid, or else between the legs of an open frame)
        let mut best: [Option<[f32; 3]>; 2] = [None; 2];
        for (it, &(yard, part)) in self.yard_items.iter().zip(&self.yard_of) {
            let (r, d, m) = ([ox - it.m[12], oy - it.m[13], oz - it.m[14]], [dx, dy, dz], &it.m);
            // (the whole of it first: a yard is a hundred things)
            let mid = [r[0], r[1] - it.h * 0.5, r[2]];
            let (rd, far) = (mid[0] * d[0] + mid[1] * d[1] + mid[2] * d[2], it.r + it.h * 0.5 + PAD);
            if mid[0] * mid[0] + mid[1] * mid[1] + mid[2] * mid[2] - rd * rd > far * far { continue; }
            let own = |v: [f32; 3]| [0, 1, 2].map(|k| m[4 * k] * v[0] + m[4 * k + 1] * v[1] + m[4 * k + 2] * v[2]);
            let (o, d) = (own(r), own(d));
            let mut hit = |loose: usize, c: P, h: P| {
                let (mut near, mut far) = (0.0f32, f32::MAX);
                for k in 0..3 { let (a, b) = ((c[k] - h[k] - PAD - o[k]) / d[k], (c[k] + h[k] + PAD - o[k]) / d[k]); near = near.max(a.min(b)); far = far.min(a.max(b)); }
                if near <= far && best[loose].is_none_or(|b| near < b[0]) { best[loose] = Some([near, yard as f32, part as f32]); }
            };
            let k = &self.kinds[it.kind as usize];
            for (c, h) in &k.solids { hit(0, *c, *h); }
            let w = (it.r * 0.5).min(0.6);
            let (mut lo, mut hi) = ([-w, 0.0, -w], [w, it.h, w]);
            for (c, h) in &k.solids { for k in 0..3 { lo[k] = lo[k].min(c[k] - h[k]); hi[k] = hi[k].max(c[k] + h[k]); } }
            hit(1, [0, 1, 2].map(|k| (lo[k] + hi[k]) * 0.5), [0, 1, 2].map(|k| (hi[k] - lo[k]) * 0.5));
        }
        best[0].or(best[1]).map_or(Vec::new(), |b| b.to_vec())
    }

    /// what of it stops a car or a person (PRIM_REC, as wasm/accra-masts solids)
    pub fn solids(&self) -> Vec<f32> {
        let mut o = Vec::new();
        for it in self.items.iter().chain(&self.yard_items) {
            for (c, h) in &self.kinds[it.kind as usize].solids {
                let w = |k: usize| it.m[k] * c[0] + it.m[4 + k] * c[1] + it.m[8 + k] * c[2] + it.m[12 + k];
                let turn = (-it.m[2]).atan2(it.m[0]);
                o.extend_from_slice(&[0.0, w(0), -w(2), w(1), h[0], h[2], h[1], turn, P_FIXED, 0.0, -turn, 0.0, 0.0, 0.0]);
            }
        }
        o
    }
}

fn push(l: &mut Vec<f32>, it: &Item, q: f32, o: [f32; 4]) {
    let mut m = it.m;
    for v in &mut m[..12] { *v *= q; }
    l.extend_from_slice(&m);
    l.extend_from_slice(&[if it.paint >= 0.0 { 2.0 } else { 0.0 }, it.paint.max(0.0), it.age, it.seed]);
    l.extend_from_slice(&o);
}
/// from the camera to a thing's axis, the nearest point of it (the shader's gridDist)
fn dist(x: f32, y: f32, z: f32, h: f32, c: P) -> f32 { len([c[0] - x, c[1] - c[1].clamp(y, y + h), c[2] - z]) }

/// viewCull.pack's 33 floats (wasm/accra-masts View, the same)
struct View { on: bool, c: P, sx: f32, sz: f32, sun: bool, near_keep: f32, shadow_max: f32, pl: [f32; 24] }
impl View {
    fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..33]);
        View { on: v[0] > 0.0, c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }
    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool { !self.on || self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r) }
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        if !self.on { return true; }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) { return true; }
        if h <= 0.0 || !self.sun { return false; }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let l = ox.hypot(oz);
        if l > self.shadow_max { ox *= self.shadow_max / l; oz *= self.shadow_max / l; }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + l.min(self.shadow_max) / 2.0 + h / 2.0)
    }
}
/// `n` quads' indices, four corners each (the thin lists' geometry)
#[wasm_bindgen]
pub fn quads(n: usize) -> Vec<u16> { (0..n).flat_map(|k| [0u16, 1, 2, 0, 2, 3].map(|i| (k * 4) as u16 + i)).collect() }

#[cfg(test)]
mod tests {
    use super::*;
    /// a yard's things are found by a click straight down on each, by their own numbers, turned as the yard is
    #[test]
    fn a_click_finds_what_stands_in_a_yard() {
        let mut rec = vec![0.0f32; yard::HEAD];
        (rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6], rec[7], rec[10], rec[11], rec[12], rec[13]) = (100.0, 50.0, 7.0, 0.6, 1.0, 3.0, 2.0, 2.0, 1.0, 14.0, 9.0, 1.0);
        let mut g = Grid::default();
        g.set_yards(&rec);
        assert_eq!(g.yard_of.len(), g.yard_items.len());
        let t = g.things();
        let (mut met, mut own) = (0, 0);
        for t in t.chunks_exact(6) { let h = g.pick_yard(t[0], 60.0, -t[1], 0.0, -1.0, 0.0); if !h.is_empty() { met += 1; if h[2] == t[4] { own += 1; } else { println!("gear {} part {} met part {}", t[3], t[4], h[2]); } } else { println!("gear {} none", t[3]); } }
        println!("{met} met, {own} their own, of {}", t.len() / 6);
        assert!(own * 10 > t.len() / 6 * 7);
        assert!(g.pick_yard(400.0, 60.0, 0.0, 0.0, -1.0, 0.0).is_empty());
        // (on sloping ground each stands on its own, and none is lost)
        let n = g.yard_items.len();
        let slope: Vec<f32> = g.things().chunks_exact(6).map(|t| 50.0 + t[0] * 0.05).collect();
        g.settle(&slope);
        assert_eq!(g.yard_items.len(), n);
        for it in &g.yard_items { assert!((it.m[13] - 50.0 - it.m[12] * 0.05).abs() < 0.6 || it.h > 10.0); }
        let r = yard_rect(&rec);
        assert_eq!(r[..4], g.rects()[..]);
        assert_eq!(r[4..], g.floors()[..]);
    }
    /// `cargo test --release budget -- --nocapture`: what each thing is made of, at each level
    #[test]
    fn budget() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../public/grid/gear.bin");
        let bodies = std::fs::read(path).map(|b| gear::bodies(&b)).unwrap_or_default();
        let mut keys: Vec<(String, u32)> = (0..gear::GEARS).filter(|g| gear::Gear::of(*g) != gear::Gear::Gantry161).map(|g| (format!("{:?}", gear::Gear::of(g)), K_GEAR + g)).collect();
        for s in 0..3 { keys.push((format!("string {s} pull"), K_STRING + s * 2 + 1)); }
        for s in 0..8 { for p in [false, true] { keys.push((format!("tower {:?} {p}", tower::Shape::of(s)), tower_key(tower::Shape::of(s), p, 0))); } }
        println!("{:<26}{:>8}{:>8}{:>8}{:>8}{:>8}{:>8}", "thing", "near", "cut", "strips", "mid", "strips", "far");
        for (n, k) in keys {
            let (m, c) = (model(k, &bodies), coarsely(true, || model(k, &bodies)));
            { println!("{n:<26}{:>8}{:>8}{:>8}{:>8}{:>8}{:>8}", m.near.i.len() / 3, c.near.i.len() / 3, m.nstrips.len(), m.mid.i.len() / 3, m.mstrips.len(), m.far.len()); }
        }
    }
    #[test]
    fn a_city_of_towers_is_chosen_quickly_and_each_once() {
        let mut recs = Vec::new(); let mut ground = Vec::new();
        for l in 0..9 {
            recs.extend([100.0, (l % 3) as f32, if l % 3 == 2 { 1.0 } else { 0.0 }, 1.0, 0.3, 0.0, 8.0, 1.0]);
            for k in 0..100 { recs.extend([k as f32 * 310.0 - 15000.0, l as f32 * 1500.0 + (k % 7) as f32 * 20.0, 0.0, -1.0, -1.0, -99.0, 0.0, 0.0]); }
            ground.extend(vec![0.0; 99 * SAMPLES]);
        }
        let mut g = Grid::new();
        let t = std::time::Instant::now();
        g.set_lines(&recs, &ground);
        println!("900 towers laid in {:?}: {} kinds, {} strips, {} items, {} wires", t.elapsed(), g.kinds.len(), g.table_len(), g.items.len(), g.laid.wires.len());
        let v = [0.0; 33];
        for (n, m, f, w) in [(60.0, 500.0, 6000.0, 1000.0), (120.0, 900.0, 14000.0, 1800.0)] {
            g.select(&v, 0.0, 20.0, 0.0, n, m, f, w, true);
            let t = std::time::Instant::now();
            for _ in 0..100 { g.select(&v, 0.0, 20.0, 0.0, n, m, f, w, true); }
            println!("near {n}: {:?} a refresh; thin {:?} wires {:?} solid {}", t.elapsed() / 100, [0, 1, 2].map(|l| g.thin_count(l)), [0, 1].map(|l| g.wire_count(l)), g.solid.iter().map(|l| l.len() / INST).sum::<usize>());
        }
        assert!(g.solids().len() / PRIM > 900 * 4);
    }
}
